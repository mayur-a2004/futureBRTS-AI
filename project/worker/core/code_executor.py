"""
Code Executor - Safe Python code execution with sandboxing
"""

import os
import sys
import asyncio
import tempfile
import subprocess
import json
import uuid
import signal
try:
    import resource
except ImportError:
    resource = None
from typing import Dict, Any, Optional
from pathlib import Path

from config.settings import settings


class CodeExecutor:
    """Safe code execution with resource limits"""

    def __init__(self):
        self.timeout = settings.PYTHON_TIMEOUT
        self.max_memory = settings.MAX_MEMORY_MB * 1024 * 1024  # bytes

    async def execute(
        self,
        job_id: str,
        command: str = "",
        prompt: str = "",
        metadata: Dict[str, Any] = None,
        code: str = None,
        file_path: str = None,
        timeout: int = None,
    ) -> Dict[str, Any]:
        """
        Execute Python code safely

        Args:
            job_id: Unique job identifier
            command: Command to execute
            prompt: User prompt/context
            metadata: Additional metadata
            code: Python code string to execute
            file_path: Path to Python file
            timeout: Execution timeout in seconds

        Returns:
            Dict with execution results
        """
        metadata = metadata or {}
        timeout = timeout or self.timeout

        # Determine what to execute
        if code:
            return await self._execute_code_string(job_id, code, timeout, metadata)
        elif file_path:
            return await self._execute_file(job_id, file_path, timeout, metadata)
        elif command:
            return await self._execute_command(job_id, command, timeout, metadata)
        else:
            raise ValueError("No code, file, or command provided")

    async def _execute_code_string(
        self,
        job_id: str,
        code: str,
        timeout: int,
        metadata: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Execute Python code string"""
        # Create temporary file
        with tempfile.NamedTemporaryFile(mode='w', suffix='.py', delete=False) as f:
            f.write(code)
            temp_path = f.name

        try:
            return await self._execute_file(job_id, temp_path, timeout, metadata)
        finally:
            os.unlink(temp_path)

    async def _execute_file(
        self,
        job_id: str,
        file_path: str,
        timeout: int,
        metadata: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Execute Python file with resource limits"""

        def set_limits():
            """Set resource limits for child process"""
            if resource:
                # Limit memory
                resource.setrlimit(resource.RLIMIT_AS, (self.max_memory, self.max_memory))
                # Limit CPU time
                resource.setrlimit(resource.RLIMIT_CPU, (timeout, timeout))
                # Limit file size
                resource.setrlimit(resource.RLIMIT_FSIZE, (10 * 1024 * 1024, 10 * 1024 * 1024))
                # Limit number of processes
                resource.setrlimit(resource.RLIMIT_NPROC, (50, 50))

        try:
            # Run in subprocess with limits
            process = await asyncio.create_subprocess_exec(
                sys.executable, file_path,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                preexec_fn=set_limits,
                cwd=os.path.dirname(file_path) or os.getcwd(),
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout,
                )
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
                return {
                    "summary": "Execution timed out",
                    "extracted_text": "",
                    "result": {
                        "status": "timeout",
                        "stdout": "",
                        "stderr": f"Execution timed out after {timeout} seconds",
                        "exit_code": -1,
                    },
                }

            stdout_text = stdout.decode('utf-8', errors='replace')
            stderr_text = stderr.decode('utf-8', errors='replace')

            return {
                "summary": "Code executed successfully" if process.returncode == 0 else "Execution failed",
                "extracted_text": stdout_text,
                "result": {
                    "status": "completed" if process.returncode == 0 else "failed",
                    "stdout": stdout_text,
                    "stderr": stderr_text,
                    "exit_code": process.returncode,
                    "file_path": file_path,
                },
            }

        except Exception as e:
            return {
                "summary": f"Execution error: {str(e)}",
                "extracted_text": "",
                "result": {
                    "status": "error",
                    "error": str(e),
                    "file_path": file_path,
                },
            }

    async def _execute_command(
        self,
        job_id: str,
        command: str,
        timeout: int,
        metadata: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Execute shell command"""
        try:
            process = await asyncio.create_subprocess_shell(
                command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=metadata.get("cwd", os.getcwd()),
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout,
                )
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
                return {
                    "summary": "Command timed out",
                    "extracted_text": "",
                    "result": {
                        "status": "timeout",
                        "stderr": f"Command timed out after {timeout} seconds",
                    },
                }

            return {
                "summary": "Command executed" if process.returncode == 0 else "Command failed",
                "extracted_text": stdout.decode('utf-8', errors='replace'),
                "result": {
                    "status": "completed" if process.returncode == 0 else "failed",
                    "stdout": stdout.decode('utf-8', errors='replace'),
                    "stderr": stderr.decode('utf-8', errors='replace'),
                    "exit_code": process.returncode,
                },
            }

        except Exception as e:
            return {
                "summary": f"Command execution error: {str(e)}",
                "extracted_text": "",
                "result": {
                    "status": "error",
                    "error": str(e),
                },
            }

    def execute_sync(self, code: str, timeout: int = None) -> Dict[str, Any]:
        """Synchronous execution for testing"""
        import asyncio
        return asyncio.run(self._execute_code_string(str(uuid.uuid4()), code, timeout or self.timeout, {}))


# Convenience function
async def execute_code(
    job_id: str,
    code: str = None,
    file_path: str = None,
    command: str = None,
    timeout: int = None,
    metadata: Dict[str, Any] = None,
) -> Dict[str, Any]:
    executor = CodeExecutor()
    return await executor.execute(job_id, command, "", metadata, code, file_path, timeout)
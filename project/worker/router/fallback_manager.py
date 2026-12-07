import logging
import hashlib
from typing import Optional
from storage.memory import memory
from rag.retriever import retriever
from rag.context_builder import context_builder
from rag.answer_synthesizer import synthesizer
from local_models.model_runner import local_llm

logger = logging.getLogger(__name__)

class HybridFallbackManager:
    """
    Orchestrates the Hybrid Intelligent AI Pipeline.
    Cache -> Remote -> Local RAG
    """
    
    def get_cache_hash(self, prompt: str) -> str:
        return hashlib.md5(prompt.strip().lower().encode()).hexdigest()

    def check_cache(self, prompt: str) -> Optional[str]:
        # Utilizing existing TitanMemory for caching
        patterns = memory.recall_patterns(prompt[:50])
        for p in patterns:
            if p.get("command") == prompt:
                return p.get("summary")
        return None

    def execute_local_rag(self, prompt: str) -> str:
        """
        Final Fallback: Retrieval Augmented Generation
        """
        logger.info("CORE: Remote APIs failed. Activating Local RAG Pipeline...")
        
        # 1. Retrieval
        results = retriever.retrieve(prompt)
        
        # 2. No web scraping here: the gateway reads public pages itself (safe reader, honest name).

        # 3. Answering
        context = context_builder.build_context(results)
        
        if not local_llm.is_loaded:
            return ""  # no local model: nothing is made up

        return synthesizer.synthesize(prompt, context)

fallback_manager = HybridFallbackManager()

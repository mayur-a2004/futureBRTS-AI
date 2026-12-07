// The Python worker answers only this machine, or a caller with the shared WORKER_TOKEN (both .env
// files hold the same value when the worker runs elsewhere). Every axios call to the worker carries it.
import axios from 'axios';

const workerBase = () => String(process.env.PYTHON_WORKER_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

axios.interceptors.request.use((config) => {
    const token = process.env.WORKER_TOKEN;
    const url = String(config.url || '');
    if (token && (url.startsWith(workerBase()) || url.startsWith('http://127.0.0.1:8000'))) {
        config.headers = config.headers || ({} as any);
        (config.headers as any)['x-worker-token'] = token;
    }
    return config;
});

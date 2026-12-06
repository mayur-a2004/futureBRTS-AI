import os
import pymongo
from typing import Any
import logging
import base64
import hashlib

logger = logging.getLogger(__name__)

class DynamicConfig:
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(DynamicConfig, cls).__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self):
        if self._initialized:
            return
            
        self.uri = os.getenv("MONGO_URI", "mongodb://127.0.0.1:27017/fueture_db")
        if "fueture_db" not in self.uri:
            if self.uri.endswith("/"):
                self.uri += "fueture_db"
            else:
                self.uri += "/fueture_db"
                
        try:
            # 🛡️ RESILIENT INITIALIZATION
            self.client = pymongo.MongoClient(self.uri, serverSelectionTimeoutMS=2000, connectTimeoutMS=2000)
            self.db_name = os.getenv("DB_NAME", "fueture_db")
            self.db = self.client[self.db_name]
            self.collection = self.db["systemsettings"]
            self.is_db_active = True
            logger.info(f"DynamicConfig Linked to DB: {self.db_name}")
        except Exception as e:
            self.is_db_active = False
            logger.warning(f"DynamicConfig DB Offline (Using ENV fallback): {e}")

        self._initialized = True

    @staticmethod
    def _open_sealed(value: str) -> str:
        """Opens a key sealed by the gateway (a1:iv:tag:body, AES-256-GCM). '' when it cannot."""
        secret = os.getenv("AI_KEYS_ENC_KEY") or os.getenv("TOKEN_ENC_KEY") or ""
        if not secret:
            return ""
        try:
            from cryptography.hazmat.primitives.ciphers.aead import AESGCM
            iv, tag, body = value[3:].split(":")
            pad = lambda s: s + "=" * (-len(s) % 4)
            key = hashlib.sha256(("ai-provider-keys:" + secret).encode("utf-8")).digest()
            data = base64.urlsafe_b64decode(pad(body)) + base64.urlsafe_b64decode(pad(tag))
            return AESGCM(key).decrypt(base64.urlsafe_b64decode(pad(iv)), data, None).decode("utf-8")
        except Exception:
            return ""

    def get(self, key: str, fallback: Any = None) -> Any:
        # 1. Try DB if active: a setting saved in the admin panel wins over the .env
        if self.is_db_active:
            try:
                setting = self.collection.find_one({"key": key})
                if setting:
                    value = setting.get("value", fallback)
                    if isinstance(value, str) and value.startswith("a1:"):
                        return self._open_sealed(value) or fallback
                    return value
            except Exception as e:
                logger.debug(f"DB Fetch skipped for {key} due to connectivity pulse.")
        
        # 2. Fallback to ENV
        env_val = os.getenv(key)
        if env_val:
            return env_val
            
        return fallback

# Global singleton instance
config = DynamicConfig()

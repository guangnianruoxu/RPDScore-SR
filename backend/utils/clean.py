import asyncio
from pathlib import Path
from datetime import datetime, timedelta

class DataCleaner:
    def __init__(self, folders, expiration_minutes=15, interval_seconds=60):
        """
        folders: list of Path 对象，需要清理的文件夹
        expiration_minutes: 文件过期时间（分钟）
        interval_seconds: 循环检查间隔（秒）
        """
        self.folders = folders
        self.expiration = timedelta(minutes=expiration_minutes)
        self.interval = interval_seconds
        self._task = None

    async def _cleanup_loop(self):
        while True:
            now = datetime.now()
            for folder in self.folders:
                for file_path in folder.iterdir():
                    if file_path.is_file():
                        mtime = datetime.fromtimestamp(file_path.stat().st_mtime)
                        if now - mtime > self.expiration:
                            try:
                                file_path.unlink()
                                print(f"[DataCleaner] Deleted: {file_path}")
                            except Exception as e:
                                print(f"[DataCleaner] Failed to delete {file_path}: {e}")
            await asyncio.sleep(self.interval)

    def start(self):
        """启动后台清理任务"""
        if not self._task:
            self._task = asyncio.create_task(self._cleanup_loop())
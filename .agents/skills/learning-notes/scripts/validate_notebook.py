"""使用全新 Python 内核顺序验证 Notebook，不写回执行输出。"""

import argparse
import sys
from pathlib import Path

import nbformat
from jupyter_client import KernelManager
from nbclient import NotebookClient


def validate_notebook(path: Path, cwd: Path | None, timeout: int) -> int:
    """执行已核对的 Notebook，返回成功执行的非空代码单元格数。

    Args:
        path: Notebook 文件路径。
        cwd: 内核工作目录；为空时使用 Notebook 所在目录。
        timeout: 单个代码单元格的超时秒数，必须为正整数。

    Raises:
        ValueError: 超时无效、存在跳过标记或实际执行数量不符。
        Exception: 文件、格式、内核或单元格执行失败时原样抛出。
    """
    if timeout < 1:
        raise ValueError("timeout 必须为正整数（秒）")
    path = path.resolve(strict=True)
    working_directory = (cwd or path.parent).resolve(strict=True)
    notebook = nbformat.read(path, as_version=4)
    nbformat.validate(notebook)
    code_cells = [cell for cell in notebook.cells if cell.cell_type == "code"]
    for cell in code_cells:
        if "skip-execution" in cell.metadata.get("tags", []):
            raise ValueError("不允许用 skip-execution 跳过代码单元格")
        cell.outputs = []
        cell.execution_count = None
    manager = KernelManager(kernel_name="python3")
    # 只修改本次内核启动参数，不注册全局 kernelspec。
    manager.kernel_spec.argv = [
        sys.executable, "-m", "ipykernel_launcher", "-f", "{connection_file}"
    ]
    client = NotebookClient(
        notebook,
        km=manager,
        timeout=timeout,
        resources={"metadata": {"path": str(working_directory)}},
        allow_errors=False,
        force_raise_errors=True,
        record_timing=False,
    )
    try:
        client.execute()
    finally:
        # 外部传入的 KernelManager 由本脚本负责回收，包括失败路径。
        if manager.has_kernel:
            manager.shutdown_kernel(now=True)
        manager.cleanup_resources()
    expected = sum(bool(cell.source.strip()) for cell in code_cells)
    executed = sum(cell.execution_count is not None for cell in code_cells)
    if executed != expected:
        raise ValueError(f"执行数量不符：{executed}/{expected}")
    nbformat.validate(notebook)
    return executed


def main() -> None:
    """解析命令行；失败时保留异常并返回非零退出码。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("notebook", type=Path)
    parser.add_argument("--cwd", type=Path, help="默认使用 Notebook 所在目录")
    parser.add_argument("--timeout", type=int, default=120, help="每格超时秒数")
    args = parser.parse_args()
    count = validate_notebook(args.notebook, args.cwd, args.timeout)
    print(f"PASS: {args.notebook.name}: {count} code cells; fresh kernel; no file written")


if __name__ == "__main__":
    main()

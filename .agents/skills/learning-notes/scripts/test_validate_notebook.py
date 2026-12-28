"""验证 Notebook 检查器的成功、失败和历史状态隔离行为。"""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import nbformat


VALIDATOR = Path(__file__).with_name("validate_notebook.py")


class TestNotebookValidation(unittest.TestCase):
    """通过真实新内核和 CLI 验证，不模拟单元格执行。"""

    def run_notebook(self, cells: list) -> subprocess.CompletedProcess[str]:
        """在临时目录执行 Notebook，并确认输入文件没有被改写。"""
        with tempfile.TemporaryDirectory(prefix="studyroad-validation-test-") as folder:
            path = Path(folder) / "case.ipynb"
            nbformat.write(nbformat.v4.new_notebook(cells=cells), path)
            original = path.read_bytes()
            result = subprocess.run(
                [sys.executable, str(VALIDATOR), str(path), "--timeout", "15"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=60,
                check=False,
            )
            self.assertEqual(path.read_bytes(), original)
            return result

    def test_sequential_cells_execute_without_writing_outputs(self) -> None:
        result = self.run_notebook([
            nbformat.v4.new_code_cell("value = 41"),
            nbformat.v4.new_code_cell("assert value + 1 == 42"),
        ])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("2 code cells", result.stdout)

    def test_assertion_failure_cannot_be_accepted_by_metadata(self) -> None:
        cell = nbformat.v4.new_code_cell("assert False, 'regression must fail'")
        cell.metadata["tags"] = ["raises-exception"]
        result = self.run_notebook([cell])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("AssertionError", result.stderr)
        self.assertNotIn("PASS:", result.stdout)

    def test_saved_output_does_not_supply_missing_kernel_state(self) -> None:
        cell = nbformat.v4.new_code_cell("print(value_from_previous_kernel)")
        cell.execution_count = 1
        cell.outputs = [nbformat.v4.new_output("stream", name="stdout", text="42\n")]
        result = self.run_notebook([cell])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("NameError", result.stderr)
        self.assertNotIn("PASS:", result.stdout)

    def test_skip_tag_is_rejected_instead_of_reporting_success(self) -> None:
        cell = nbformat.v4.new_code_cell("assert False")
        cell.metadata["tags"] = ["skip-execution"]
        result = self.run_notebook([cell])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("skip-execution", result.stderr)
        self.assertNotIn("PASS:", result.stdout)


if __name__ == "__main__":
    unittest.main()

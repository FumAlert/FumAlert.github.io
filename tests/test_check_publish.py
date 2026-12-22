"""Tests for the check that runs before publication. Names and addresses are invented."""
import unittest

from pipeline.check_publish import CONFIG, operator, problems


def config(name, email):
    return f"export const OPERATOR = {{\n  name: {name},\n  email: {email},\n  address: '',\n}};\n"


class CheckPublish(unittest.TestCase):
    def test_real_config_has_the_fields(self):
        self.assertEqual(set(operator(CONFIG.read_text(encoding="utf-8"))), {"name", "email", "address"})

    def test_empty_details_stop_publication(self):
        self.assertEqual(len(problems(config("''", "''"))), 2)
        self.assertEqual(len(problems(config("'  '", "'contact@example.org'"))), 1)
        self.assertEqual(len(problems(config("'Test'", "'not an address'"))), 1)
        self.assertEqual(len(problems("")), 2)

    def test_complete_details_pass(self):
        self.assertEqual(problems(config("'Asociația Test'", "'contact@example.org'")), [])
        self.assertEqual(problems(config('"Test d\'Or"', '"contact@example.org"')), [])


if __name__ == "__main__":
    unittest.main()

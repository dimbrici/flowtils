.PHONY: hooks check test

hooks:
	python3 .github/scripts/install-repository-hooks.py

check:
	pre-commit run --all-files

test:
	pre-commit run --all-files --hook-stage pre-push

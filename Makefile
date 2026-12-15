.PHONY: hooks check test

hooks:
	pre-commit install

check:
	pre-commit run --all-files

test:
	pre-commit run --all-files --hook-stage pre-push

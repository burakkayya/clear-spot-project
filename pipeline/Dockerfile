FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 curl osmium-tool && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pyproject.toml /app/pyproject.toml
RUN mkdir -p /app/clearspot && touch /app/clearspot/__init__.py && pip install -e ".[dev]"
COPY . /app
CMD ["clearspot", "--help"]

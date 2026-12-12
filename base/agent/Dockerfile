FROM python:3.13-slim
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1 LP_BIND=0.0.0.0
WORKDIR /app
COPY pyproject.toml .
COPY lpagent ./lpagent
COPY fixtures ./fixtures
# pip solo hace falta para instalar: se quita para que la imagen no lleve sus dependencias empaquetadas (Trivy).
RUN pip install ".[pg]" && pip uninstall -y pip && useradd --system --no-create-home agent
USER agent
EXPOSE 8090
CMD ["python", "-m", "lpagent.server"]

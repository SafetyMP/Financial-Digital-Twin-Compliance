FROM python:3.11-alpine@sha256:da9a76d02c65b0c36a747267b4fb1947b7809e36fb777451979671f624980db2
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1

# BusyBox supplies wget for the Compose health check.
RUN apk upgrade --no-cache && apk add --no-cache libstdc++
# Only hashed wheels are installed. The runtime needs no package installer or build tools.
RUN python -m pip uninstall --yes wheel setuptools && \
    printf '%s\n' 'pip==26.3.1 --hash=sha256:5a08f47025d7d2502ca1434017098ba9ad26ab253cbfde8065aa4accc0d22afb' \
    | python -m pip install --no-cache-dir --only-binary=:all: --require-hashes -r /dev/stdin

COPY requirements.txt .
RUN python -m pip install --no-cache-dir --only-binary=:all: --require-hashes -r requirements.txt && \
    python -m pip check && \
    python -m pip uninstall --yes pip
# The standard-library bootstrapper embeds older pip and setuptools wheels.
RUN rm -r /usr/local/lib/python3.11/ensurepip

COPY reporting_service ./reporting_service
COPY migrations ./migrations
COPY tests ./tests
USER 65532:65532
EXPOSE 8095
ENV REPORTING_SERVICE_HTTP_ADDR=:8095
CMD ["python", "-m", "uvicorn", "reporting_service.main:app", "--host", "0.0.0.0", "--port", "8095"]

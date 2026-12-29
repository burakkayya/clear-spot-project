# SWAN (TU Delft, GPL-3) as one static program, from the repository root: docker build -o data/tools pipeline/swan
# Only tools/swan_coves.py runs it, on the computer that makes the tables; the app and the servers never carry it.
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends gfortran make perl curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN curl -fsSLO https://swanmodel.sourceforge.io/download/zip/swan4151.tar.gz \
 && echo "325c229f3dde0b812db4ec9ae6fa1cd4086d2109562c389576590ce8f94b26bb  swan4151.tar.gz" | sha256sum -c && tar xzf swan4151.tar.gz
WORKDIR /src/swan4151
RUN make config && make ser FLAGS_OPT=-O2 FLAGS_SER=-static && cp swan.exe /swan && strip /swan
FROM scratch
COPY --from=build /swan /swan

FROM eclipse-temurin:21-jre
ARG PHOTON_VERSION=0.7.4
WORKDIR /photon
ADD https://github.com/komoot/photon/releases/download/${PHOTON_VERSION}/photon-opensearch-${PHOTON_VERSION}.jar /photon/photon.jar
EXPOSE 2322
ENTRYPOINT ["java", "-Xmx2g", "-jar", "/photon/photon.jar", "-data-dir", "/photon/data", "-listen-ip", "0.0.0.0", "-cors-any"]

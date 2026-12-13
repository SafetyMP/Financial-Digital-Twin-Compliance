FROM flink:1.20.5-java17@sha256:b5f45470f4fb459b074e9da0ffe6ccf1f6b653d99b315a7b74563ceb5c2df2b8 AS distribution

# Replace the complete Log4j set together. Keep the Flink distribution, plugins,
# licenses and entrypoint at the same version as the deployed cluster.
RUN mkdir /old-log4j && mv /opt/flink/lib/log4j-*-2.24.3.jar /old-log4j/
ADD --checksum=sha256:6f063c9c533788cb548d88ddb4bc7c59fbdb830182fc23d19e8d16ed0d8e2986 --chmod=0444 https://repo.maven.apache.org/maven2/org/apache/logging/log4j/log4j-1.2-api/2.26.1/log4j-1.2-api-2.26.1.jar /opt/flink/lib/
ADD --checksum=sha256:f1810a4704ccce019d02bba029dc02a4f2ac0c997f647b465e7d409c1927f822 --chmod=0444 https://repo.maven.apache.org/maven2/org/apache/logging/log4j/log4j-api/2.26.1/log4j-api-2.26.1.jar /opt/flink/lib/
ADD --checksum=sha256:2ec8c3bf5a6d7c89be8620116a2fc973f7dda1ad0261ad393c4d4726edfd3dcb --chmod=0444 https://repo.maven.apache.org/maven2/org/apache/logging/log4j/log4j-core/2.26.1/log4j-core-2.26.1.jar /opt/flink/lib/
ADD --checksum=sha256:1afc7b00db35d6bdc309b35cee01dd114b292c2d903975f2987da870b24cea6e --chmod=0444 https://repo.maven.apache.org/maven2/org/apache/logging/log4j/log4j-slf4j-impl/2.26.1/log4j-slf4j-impl-2.26.1.jar /opt/flink/lib/

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
RUN apk upgrade --no-cache && apk add --no-cache \
      openjdk17-jre-headless bash ca-certificates coreutils findutils grep sed procps \
      gcompat libstdc++ jemalloc \
    && addgroup -S -g 9999 flink \
    && adduser -S -D -H -u 9999 -G flink -h /opt/flink flink
# The upstream entrypoint expands FLINK_PROPERTIES with envsubst and looks up
# jemalloc by architecture. The cluster health check calls curl.
RUN apk add --no-cache gettext-envsubst curl \
    && mkdir -p "/usr/lib/$(uname -m)-linux-gnu" \
    && ln -s /usr/lib/libjemalloc.so.2 "/usr/lib/$(uname -m)-linux-gnu/libjemalloc.so"
ENV FLINK_HOME=/opt/flink JAVA_HOME=/usr/lib/jvm/java-17-openjdk
ENV PATH="${FLINK_HOME}/bin:${JAVA_HOME}/bin:${PATH}"
WORKDIR /opt/flink
COPY --from=distribution /docker-entrypoint.sh /
COPY --from=distribution /opt/flink/ /opt/flink/
RUN mkdir -p usrlib && chmod 0755 usrlib && chown -R flink:flink conf log plugins
COPY --chmod=0444 target/compliance-cep-0.1.0-SNAPSHOT.jar /opt/flink/usrlib/compliance-cep.jar
USER flink
EXPOSE 6123 8081
ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["help"]

FROM alpine:3.23
RUN apk add --no-cache git git-daemon busybox-extras && mkdir /www /www/cgi-bin && \
    printf '%s\n' '#!/bin/sh' 'export GIT_PROJECT_ROOT=/tmp/repos GIT_HTTP_EXPORT_ALL=1' 'exec git http-backend' > /www/cgi-bin/git && chmod 755 /www/cgi-bin/git && test -x "$(git --exec-path)/git-http-backend"
USER 10001
CMD ["sh","-ec","git clone --bare -b main /source/chart.bundle /tmp/repos/chart.git && git -C /tmp/repos/chart.git config http.receivepack false && exec httpd -f -p 8080 -h /www"]

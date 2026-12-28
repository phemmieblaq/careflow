# Sourced only by the local K3s branch of ops/helmctl.
certdir="$state/tls"
mkdir -p "$certdir"
cert="$certdir/stage.crt"
key="$certdir/stage.key"
if [[ ! -s $key || ! -s $cert ]] || ! openssl x509 -in "$cert" -checkend 604800 -noout >/dev/null; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -sha256 \
    -days 90 -subj "/CN=careflow.localhost" \
    -addext "subjectAltName=DNS:careflow.localhost" \
    -addext "basicConstraints=critical,CA:FALSE" \
    -addext "keyUsage=critical,digitalSignature" \
    -addext "extendedKeyUsage=serverAuth" \
    -keyout "$key.new" -out "$cert.new"
  mv "$key.new" "$key"
  mv "$cert.new" "$cert"
fi
k create secret tls careflow-tls --key="$key" --cert="$cert" --dry-run=client -o yaml |
  k apply --server-side --field-manager=careflow-stage-tls -f -
revision=$(openssl x509 -in "$cert" -noout -serial)
args+=(-f ops/helm/https.yaml --set-string "webUrl=https://careflow.localhost:8443" --set-string "gateway.certificateRevision=${revision#serial=}")

locals {
  k3s_config = file("${path.module}/../k3s/config.yaml")
  k3s_bootstrap = {
    packages = ["ca-certificates", "curl", "iptables"]
    write_files = [
      {
        path        = "/etc/rancher/k3s/config.yaml"
        permissions = "0600"
        content     = local.k3s_config
      },
      {
        path        = "/etc/systemd/system/k3s.service"
        permissions = "0644"
        content     = <<-UNIT
          [Unit]
          Description=CareFlow single-node K3s
          Wants=network-online.target
          After=network-online.target

          [Service]
          Type=notify
          Delegate=yes
          KillMode=process
          ExecStartPre=-/sbin/modprobe overlay
          ExecStartPre=-/sbin/modprobe br_netfilter
          ExecStart=/usr/local/bin/k3s server
          LimitNOFILE=1048576
          TasksMax=infinity
          Restart=always
          RestartSec=5
          TimeoutStartSec=0

          [Install]
          WantedBy=multi-user.target
        UNIT
      }
    ]
    runcmd = [
      ["bash", "-ec", <<-INSTALL
        test "$(uname -m)" = aarch64
        tmp=$(mktemp)
        trap 'rm -f "$tmp"' EXIT
        curl --fail --silent --show-error --location --retry 4 --proto '=https' --proto-redir '=https' \
          'https://github.com/k3s-io/k3s/releases/download/v1.35.2%2Bk3s1/k3s-arm64' -o "$tmp"
        echo "228809a7ef47d25c1bdbe746944931ec2fd2edf842b9cf50f1dd4f9ec2505b0e  $tmp" | sha256sum -c -
        install -m 0755 "$tmp" /usr/local/bin/k3s
        systemctl daemon-reload
        systemctl enable --now --no-block k3s.service
      INSTALL
      ]
    ]
  }
}

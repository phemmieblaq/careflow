mock_provider "oci" {
  mock_data "oci_identity_region_subscriptions" {
    defaults = {
      region_subscriptions = [{ region_name = "uk-london-1", is_home_region = true }]
    }
  }
  mock_data "oci_core_images" {
    defaults = { images = [{ id = "ocid1.image.oc1..example" }] }
  }
}

variables {
  free_capacity_confirmed = true
  lab = {
    tenancy_id          = "ocid1.tenancy.oc1..example"
    compartment_id      = "ocid1.compartment.oc1..example"
    availability_domain = "example:UK-LONDON-1-AD-1"
    region              = "uk-london-1"
    admin_cidr          = "192.0.2.10/32"
    ssh_public_key      = "ssh-ed25519 Zml4dHVyZQ== test"
  }
}

run "single_arm_node" {
  command = plan
  assert {
    condition = (
      length(oci_core_instance.node) == 1 &&
      oci_core_instance.node["lab"].shape == "VM.Standard.A1.Flex" &&
      oci_core_instance.node["lab"].shape_config[0].ocpus == 2 &&
      oci_core_instance.node["lab"].shape_config[0].memory_in_gbs == 12 &&
      tonumber(oci_core_instance.node["lab"].source_details[0].boot_volume_size_in_gbs) == 50
    )
    error_message = "Unexpected machine or storage allocation."
  }
  assert {
    condition = length(oci_core_security_list.lab["lab"].ingress_security_rules) == 1 && alltrue([
      for rule in oci_core_security_list.lab["lab"].ingress_security_rules :
      rule.source == var.lab.admin_cidr && rule.protocol == "6" && rule.tcp_options[0].min == 22 && rule.tcp_options[0].max == 22
    ])
    error_message = "Only operator SSH should be reachable."
  }
}

run "unconfirmed_capacity" {
  command = plan
  variables {
    free_capacity_confirmed = false
  }
  expect_failures = [var.free_capacity_confirmed]
}

run "reject_public_ssh" {
  command = plan
  variables {
    lab = merge(var.lab, { admin_cidr = "0.0.0.0/0" })
  }
  expect_failures = [var.lab]
}

run "reject_other_region" {
  command = plan
  variables {
    lab = merge(var.lab, { region = "us-ashburn-1" })
  }
  expect_failures = [oci_core_vcn.lab["lab"]]
}

run "reject_missing_image" {
  command = plan
  override_data {
    target = data.oci_core_images.ubuntu
    values = { images = [] }
  }
  expect_failures = [oci_core_instance.node["lab"]]
}

run "reject_invalid_key" {
  command = plan
  variables {
    lab = merge(var.lab, { ssh_public_key = "not a public key" })
  }
  expect_failures = [var.lab]
}

run "private_k3s_bootstrap" {
  command = plan
  assert {
    condition = (
      startswith(base64decode(oci_core_instance.node["lab"].metadata["user_data"]), "#cloud-config\n") &&
      yamldecode(local.k3s_config)["cluster-cidr"] == "10.52.0.0/16" &&
      yamldecode(local.k3s_config)["service-cidr"] == "10.53.0.0/16" &&
      yamldecode(local.k3s_config)["secrets-encryption"] &&
      strcontains(local.k3s_bootstrap.runcmd[0][2], "sha256sum -c -")
    )
    error_message = "Expected the checked ARM installer and separate K3s networks."
  }
}

run "dedicated_compartment" {
  command = plan
  variables {
    lab = merge(var.lab, { compartment_id = "create" })
  }
  assert {
    condition     = length(oci_identity_compartment.lab) == 1 && oci_identity_compartment.lab["lab"].name == "careflow-lab" && !oci_identity_compartment.lab["lab"].enable_delete
    error_message = "Expected a dedicated protected compartment."
  }
}

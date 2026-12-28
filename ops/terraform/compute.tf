data "oci_core_images" "ubuntu" {
  for_each       = local.nodes
  compartment_id = each.value.compartment_id == "create" ? each.value.tenancy_id : local.nodes[each.key].compartment_id
  shape          = local.shape
  sort_by        = "TIMECREATED"
  sort_order     = "DESC"

  filter {
    name   = "display_name"
    values = ["^Canonical-Ubuntu-24[.]04(-Minimal)?-aarch64-.*"]
    regex  = true
  }
}

resource "oci_core_instance" "node" {
  for_each            = local.nodes
  compartment_id      = local.destination[each.key]
  availability_domain = each.value.availability_domain
  display_name        = "careflow-k3s"
  shape               = local.shape
  freeform_tags       = local.tags

  shape_config {
    ocpus         = 2
    memory_in_gbs = 12
  }

  create_vnic_details {
    subnet_id        = oci_core_subnet.lab[each.key].id
    assign_public_ip = true
  }

  source_details {
    source_type             = "image"
    source_id               = try(data.oci_core_images.ubuntu[each.key].images[0].id, null)
    boot_volume_size_in_gbs = 50
  }

  metadata = {
    user_data           = base64encode("#cloud-config\n${yamlencode(local.k3s_bootstrap)}")
    ssh_authorized_keys = trimspace(each.value.ssh_public_key)
  }

  instance_options {
    are_legacy_imds_endpoints_disabled = true
  }

  lifecycle {
    prevent_destroy = true
    # New Ubuntu builds should not replace a running database host.
    ignore_changes = [source_details[0].source_id]
    precondition {
      condition     = length(data.oci_core_images.ubuntu[each.key].images) > 0
      error_message = "No compatible Ubuntu ARM image found. Check the regional image catalogue."
    }
  }
}

output "node_public_ip" {
  description = "SSH destination after a separately authorised deployment."
  value       = try(oci_core_instance.node["lab"].public_ip, null)
}

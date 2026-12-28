data "oci_identity_region_subscriptions" "account" {
  for_each   = local.nodes
  tenancy_id = each.value.tenancy_id
}

resource "oci_core_vcn" "lab" {
  for_each       = local.nodes
  compartment_id = local.destination[each.key]
  display_name   = "careflow-lab"
  cidr_blocks    = ["10.42.0.0/16"]
  freeform_tags  = local.tags

  lifecycle {
    precondition {
      condition = anytrue([
        for region in data.oci_identity_region_subscriptions.account[each.key].region_subscriptions :
        region.is_home_region && region.region_name == each.value.region
      ])
      error_message = "CareFlow must run in the tenancy home region."
    }
  }
}

resource "oci_core_internet_gateway" "lab" {
  for_each       = local.nodes
  compartment_id = local.destination[each.key]
  vcn_id         = oci_core_vcn.lab[each.key].id
  display_name   = "careflow-internet"
  enabled        = true
  freeform_tags  = local.tags
}

resource "oci_core_route_table" "lab" {
  for_each       = local.nodes
  compartment_id = local.destination[each.key]
  vcn_id         = oci_core_vcn.lab[each.key].id
  display_name   = "careflow-routes"
  freeform_tags  = local.tags
  route_rules {
    destination       = "0.0.0.0/0"
    destination_type  = "CIDR_BLOCK"
    network_entity_id = oci_core_internet_gateway.lab[each.key].id
  }
}

resource "oci_core_security_list" "lab" {
  for_each       = local.nodes
  compartment_id = local.destination[each.key]
  vcn_id         = oci_core_vcn.lab[each.key].id
  display_name   = "careflow-admin-only"
  freeform_tags  = local.tags

  ingress_security_rules {
    description = "SSH from the operator's address only"
    protocol    = "6"
    source      = each.value.admin_cidr
    tcp_options {
      min = 22
      max = 22
    }
  }

  egress_security_rules {
    protocol    = "all"
    destination = "0.0.0.0/0"
  }
}

resource "oci_core_subnet" "lab" {
  for_each                   = local.nodes
  compartment_id             = local.destination[each.key]
  vcn_id                     = oci_core_vcn.lab[each.key].id
  display_name               = "careflow-node"
  cidr_block                 = "10.42.1.0/24"
  prohibit_public_ip_on_vnic = false
  route_table_id             = oci_core_route_table.lab[each.key].id
  security_list_ids          = [oci_core_security_list.lab[each.key].id]
  freeform_tags              = local.tags
}

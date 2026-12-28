mock_provider "oci" {}

run "disabled_by_default" {
  command = plan
  assert {
    condition = alltrue([
      length(oci_identity_compartment.lab) == 0,
      length(oci_core_instance.node) == 0,
      length(oci_core_vcn.lab) == 0,
      length(oci_core_subnet.lab) == 0,
      length(oci_core_internet_gateway.lab) == 0,
      length(oci_core_security_list.lab) == 0,
      length(oci_core_route_table.lab) == 0
    ])
    error_message = "The disabled configuration must create nothing."
  }
}

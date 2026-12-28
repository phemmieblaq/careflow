variable "lab" {
  description = "Leave null for local checks. Use only after checking free capacity and existing tenancy usage."
  type = object({
    tenancy_id          = string
    compartment_id      = string
    region              = string
    availability_domain = string
    admin_cidr          = string
    ssh_public_key      = string
  })
  default = null

  validation {
    condition = var.lab == null ? true : (
      can(regex("^ocid1.tenancy[.]", var.lab.tenancy_id)) &&
      (var.lab.compartment_id == "create" || can(regex("^ocid1.compartment[.]", var.lab.compartment_id))) &&
      length(trimspace(var.lab.availability_domain)) > 0 &&
      length(trimspace(var.lab.region)) > 0
    )
    error_message = "Specify the tenancy, a dedicated compartment, home region and availability domain."
  }

  validation {
    condition = var.lab == null ? true : (
      can(cidrnetmask(var.lab.admin_cidr)) &&
      endswith(var.lab.admin_cidr, "/32") &&
      var.lab.admin_cidr != "0.0.0.0/32"
    )
    error_message = "SSH requires one administrator IPv4 address with a /32 prefix."
  }

  validation {
    condition     = var.lab == null ? true : can(regex("^ssh-(ed25519|rsa) [A-Za-z0-9+/]+={0,2}( [^\\r\\n]*)?$", trimspace(var.lab.ssh_public_key)))
    error_message = "Supply a single OpenSSH public key. Never put a private key in Terraform."
  }
}

variable "free_capacity_confirmed" {
  description = "Explicit operator acknowledgement after checking Oracle Always Free eligibility and unused allowance."
  type        = bool
  default     = false

  validation {
    condition     = var.lab == null || var.free_capacity_confirmed
    error_message = "Verify account-wide free capacity before enabling the lab."
  }
}

provider "oci" {
  region = try(var.lab.region, null)
}

locals {
  nodes = var.lab == null ? {} : { lab = var.lab }
  shape = "VM.Standard.A1.Flex"
  tags  = { project = "careflow", environment = "portfolio", managed_by = "terraform" }
}

resource "oci_identity_compartment" "lab" {
  for_each       = { for k, v in local.nodes : k => v if v.compartment_id == "create" }
  compartment_id = each.value.tenancy_id
  name           = "careflow-lab"
  description    = "CareFlow synthetic portfolio environment"
  freeform_tags  = local.tags
  enable_delete  = false
  lifecycle {
    prevent_destroy = true
  }
}

locals {
  destination = { for k, v in local.nodes : k => v.compartment_id == "create" ? oci_identity_compartment.lab[k].id : v.compartment_id }
}

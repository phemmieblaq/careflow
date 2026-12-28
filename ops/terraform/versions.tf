terraform {
  required_version = ">= 1.13.5, < 2.0.0"

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "= 7.25.0"
    }
  }
}

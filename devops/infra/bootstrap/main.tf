resource "aws_s3_bucket" "tfstate" {
  bucket = var.tfstate_bucket_name

  tags = merge(var.bootstrap_tags, {
    Name = var.tfstate_bucket_name
  })
}

resource "aws_s3_bucket_versioning" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

data "aws_iam_policy_document" "tfstate_tls" {
  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    resources = [
      aws_s3_bucket.tfstate.arn,
      "${aws_s3_bucket.tfstate.arn}/*"
    ]

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "tfstate_tls" {
  bucket = aws_s3_bucket.tfstate.id
  policy = data.aws_iam_policy_document.tfstate_tls.json
}

module "ecr" {
  source = "../modules/ecr"

  repositories = ["miro-m01-web", "miro-m01-api", "miro-m01-mcp"]
  keep_count   = 15
  tags         = var.bootstrap_tags
}

module "iam_oidc" {
  source = "../modules/iam-oidc"

  aws_region                  = var.aws_region
  account_id                  = var.account_id
  github_repo                 = var.github_repo
  github_immutable_sub_prefix = "repo:moazm01@249240045/MiroM01@1476014759"
  create_oidc_provider        = var.create_oidc_provider
  ecr_repository_arns         = values(module.ecr.repository_arns)
  tfstate_bucket_name         = aws_s3_bucket.tfstate.id
  tags                        = var.bootstrap_tags
}

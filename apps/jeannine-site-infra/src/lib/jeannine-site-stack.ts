import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export interface JeannineSiteStackProps extends StackProps {
  /** Apex domain, e.g. `jeanninecasselman.com`. `www.` redirects to it. */
  readonly domainName: string;
  /**
   * Route 53 hosted zone for `domainName`. Defaults to looking it up by name,
   * which requires the stack to have an explicit account and region.
   */
  readonly hostedZone?: route53.IHostedZone;
  /**
   * GitHub repository (`owner/name`) whose `main` branch may publish the site
   * through GitHub Actions OIDC. Omit to skip creating the deploy role.
   */
  readonly githubRepository?: string;
}

/** Fixed so the workflow can reference the role ARN without a lookup. */
export const GITHUB_DEPLOY_ROLE_NAME = 'jeannine-site-github-deploy';

/**
 * Static hosting for jeannine-site: a private S3 bucket served through
 * CloudFront (Origin Access Control) with an ACM certificate and Route 53
 * aliases for the apex and `www.` domains.
 *
 * Must be deployed to us-east-1, because CloudFront only accepts ACM
 * certificates from that region.
 */
export class JeannineSiteStack extends Stack {
  readonly bucket: s3.Bucket;
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: JeannineSiteStackProps) {
    super(scope, id, props);

    const { domainName } = props;
    const wwwDomainName = `www.${domainName}`;

    const hostedZone =
      props.hostedZone ??
      route53.HostedZone.fromLookup(this, 'HostedZone', { domainName });

    const certificate = new acm.Certificate(this, 'Certificate', {
      domainName,
      subjectAlternativeNames: [wwwDomainName],
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    this.bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // The bucket only holds build output, which CI can always recreate, but
      // keep it on stack deletion so a mistaken `cdk destroy` can't take the
      // site offline mid-flight.
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Runs on every viewer request: sends www to the apex domain, and serves
    // index.html for client-side routes (paths with no file extension) so the
    // Angular router can handle them. Requests for missing files still reach
    // S3 and fall through to the error responses below.
    const viewerRequestFunction = new cloudfront.Function(
      this,
      'ViewerRequestFunction',
      {
        runtime: cloudfront.FunctionRuntime.JS_2_0,
        comment: `www redirect and SPA routing for ${domainName}`,
        code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  var host = request.headers.host && request.headers.host.value;
  if (host === '${wwwDomainName}') {
    var qs = Object.keys(request.querystring).map(function (k) {
      var v = request.querystring[k];
      return v.value ? k + '=' + v.value : k;
    }).join('&');
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: {
        location: { value: 'https://${domainName}' + request.uri + (qs ? '?' + qs : '') },
      },
    };
  }
  var lastSegment = request.uri.substring(request.uri.lastIndexOf('/') + 1);
  if (lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
`),
      },
    );

    const responseHeadersPolicy = new cloudfront.ResponseHeadersPolicy(
      this,
      'SecurityHeaders',
      {
        comment: `Security headers for ${domainName}`,
        securityHeadersBehavior: {
          strictTransportSecurity: {
            accessControlMaxAge: Duration.days(365),
            includeSubdomains: true,
            override: true,
          },
          contentTypeOptions: { override: true },
          frameOptions: {
            frameOption: cloudfront.HeadersFrameOption.DENY,
            override: true,
          },
          referrerPolicy: {
            referrerPolicy:
              cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
            override: true,
          },
          contentSecurityPolicy: {
            contentSecurityPolicy: contentSecurityPolicy(),
            override: true,
          },
        },
        customHeadersBehavior: {
          customHeaders: [
            {
              header: 'Permissions-Policy',
              value: 'camera=(), microphone=(), geolocation=(), payment=()',
              override: true,
            },
          ],
        },
      },
    );

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: domainName,
      domainNames: [domainName, wwwDomainName],
      certificate,
      defaultRootObject: 'index.html',
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(this.bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
        responseHeadersPolicy,
        functionAssociations: [
          {
            function: viewerRequestFunction,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          },
        ],
      },
      // Without s3:ListBucket, S3 answers a missing key with 403. Serve the
      // app shell with a real 404 so the Angular not-found page renders and
      // crawlers see the right status.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: '/index.html',
        ttl: Duration.minutes(5),
      })),
    });

    const aliasTarget = route53.RecordTarget.fromAlias(
      new targets.CloudFrontTarget(this.distribution),
    );
    for (const [id, recordName] of [
      ['Apex', domainName],
      ['Www', wwwDomainName],
    ]) {
      new route53.ARecord(this, `${id}ARecord`, {
        zone: hostedZone,
        recordName,
        target: aliasTarget,
      });
      new route53.AaaaRecord(this, `${id}AaaaRecord`, {
        zone: hostedZone,
        recordName,
        target: aliasTarget,
      });
    }

    if (props.githubRepository) {
      this.addGithubDeployRole(props.githubRepository);
    }

    new CfnOutput(this, 'BucketName', { value: this.bucket.bucketName });
    new CfnOutput(this, 'DistributionId', {
      value: this.distribution.distributionId,
    });
    new CfnOutput(this, 'DistributionDomainName', {
      value: this.distribution.distributionDomainName,
    });
  }

  /**
   * A role GitHub Actions can assume (no long-lived keys) that can only do
   * what `scripts/publish.sh` needs: read this stack's outputs, sync the
   * bucket, and invalidate the distribution.
   */
  private addGithubDeployRole(repository: string): void {
    // An account can hold only one provider per issuer URL. If another stack
    // ever needs GitHub OIDC, import this one by ARN instead of creating a
    // second; it is retained so deleting this stack can't break that stack.
    const provider = new iam.OidcProviderNative(this, 'GithubOidcProvider', {
      url: 'https://token.actions.githubusercontent.com',
      clientIds: ['sts.amazonaws.com'],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const role = new iam.Role(this, 'GithubDeployRole', {
      roleName: GITHUB_DEPLOY_ROLE_NAME,
      description: `GitHub Actions (${repository}@main) publishes jeannine-site`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(provider.oidcProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': `repo:${repository}:ref:refs/heads/main`,
        },
      }),
    });

    this.bucket.grantReadWrite(role);
    this.distribution.grantCreateInvalidation(role);
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudformation:DescribeStacks'],
        resources: [this.stackId],
      }),
    );

    new CfnOutput(this, 'GithubDeployRoleArn', { value: role.roleArn });
  }
}

/**
 * Content-Security-Policy for the Angular build.
 *
 * - `script-src` allows the bundle plus the hash of the one inline script
 *   Angular's critical-CSS inliner (beasties) adds to index.html. If an Angular
 *   upgrade changes that snippet the hash stops matching; that only logs a CSP
 *   violation, since index.html also loads the stylesheet unconditionally.
 * - `style-src 'unsafe-inline'` is required: Angular and FontAwesome inject
 *   component styles as `<style>` tags at runtime.
 * - Google Fonts serves the CSS from fonts.googleapis.com and the font files
 *   from fonts.gstatic.com.
 * - `frame-src` allows the Spotify playlist embed in the About section.
 * - `connect-src` will need the intake API's origin once it exists.
 */
function contentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'sha256-LMY6wYoFV9I4wWzxaq1N/dTpl4iurQktw706UCHK3vM='",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    'frame-src https://open.spotify.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

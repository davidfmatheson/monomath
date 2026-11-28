import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { JeannineSiteStack } from './jeannine-site-stack';

function synth(): Template {
  // Pre-seed the hosted-zone lookup so synthesis needs no AWS credentials.
  const app = new App({
    context: {
      'hosted-zone:account=123456789012:domainName=example.com:region=us-east-1':
        { Id: '/hostedzone/Z123', Name: 'example.com.' },
    },
  });
  const stack = new JeannineSiteStack(app, 'Site', {
    domainName: 'example.com',
    githubRepository: 'owner/repo',
    env: { account: '123456789012', region: 'us-east-1' },
  });
  return Template.fromStack(stack);
}

describe('JeannineSiteStack', () => {
  const template = synth();

  it('keeps the bucket private and retained', () => {
    template.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Retain',
      Properties: {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
      },
    });
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
  });

  it('issues a certificate for the apex and www domains', () => {
    template.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'example.com',
      SubjectAlternativeNames: ['www.example.com'],
      ValidationMethod: 'DNS',
    });
  });

  it('serves both domains over HTTPS with SPA fallbacks', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['example.com', 'www.example.com'],
        DefaultRootObject: 'index.html',
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
        }),
        CustomErrorResponses: [
          Match.objectLike({ ErrorCode: 403, ResponseCode: 404 }),
          Match.objectLike({ ErrorCode: 404, ResponseCode: 404 }),
        ],
      }),
    });
  });

  it('sends HSTS and a CSP', () => {
    template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: Match.objectLike({
        SecurityHeadersConfig: Match.objectLike({
          StrictTransportSecurity: Match.objectLike({
            AccessControlMaxAgeSec: 31536000,
          }),
          ContentSecurityPolicy: Match.objectLike({
            ContentSecurityPolicy: Match.stringLikeRegexp("default-src 'self'"),
          }),
        }),
      }),
    });
  });

  it('points apex and www at the distribution over IPv4 and IPv6', () => {
    template.resourceCountIs('AWS::Route53::RecordSet', 4);
    for (const Name of ['example.com.', 'www.example.com.']) {
      for (const Type of ['A', 'AAAA']) {
        template.hasResourceProperties('AWS::Route53::RecordSet', {
          Name,
          Type,
        });
      }
    }
  });

  it('lets only the repo main branch assume the deploy role via OIDC', () => {
    template.resourceCountIs('AWS::IAM::OIDCProvider', 1);
    template.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'jeannine-site-github-deploy',
      AssumeRolePolicyDocument: Match.objectLike({
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub':
                  'repo:owner/repo:ref:refs/heads/main',
              },
            },
          }),
        ],
      }),
    });
  });

  it('limits the deploy role to publishing', () => {
    const policies = template.findResources('AWS::IAM::Policy', {
      Properties: {
        Roles: [{ Ref: Match.stringLikeRegexp('GithubDeployRole') }],
      },
    });
    const actions = Object.values(policies)
      .flatMap((p) => p.Properties.PolicyDocument.Statement)
      .flatMap((st: { Action: string | string[] }) => [st.Action].flat());
    expect(actions).toContain('cloudfront:CreateInvalidation');
    expect(actions).toContain('cloudformation:DescribeStacks');
    expect(actions.some((a) => a.startsWith('iam:'))).toBe(false);
  });
});

import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as route53 from 'aws-cdk-lib/aws-route53';
import { Stack } from 'aws-cdk-lib';
import { JeannineSiteStack } from './jeannine-site-stack';

function synth(): Template {
  const app = new App();
  const zoneStack = new Stack(app, 'Zone', {
    env: { account: '123456789012', region: 'us-east-1' },
  });
  const hostedZone = route53.HostedZone.fromHostedZoneAttributes(
    zoneStack,
    'Zone',
    { hostedZoneId: 'Z123', zoneName: 'example.com' },
  );
  const stack = new JeannineSiteStack(app, 'Site', {
    domainName: 'example.com',
    hostedZone,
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
});

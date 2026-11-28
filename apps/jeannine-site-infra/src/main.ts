import { App } from 'aws-cdk-lib';
import { JeannineSiteStack } from './lib/jeannine-site-stack';

const app = new App();

const domainName = app.node.tryGetContext('domainName');
if (!domainName) {
  throw new Error('Set the "domainName" context value in cdk.json.');
}

new JeannineSiteStack(app, 'JeannineSite', {
  domainName,
  githubRepository: app.node.tryGetContext('githubRepository'),
  // CloudFront requires its ACM certificate in us-east-1, so the whole stack
  // lives there. The account comes from whatever credentials run `cdk`.
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
  description: `Static hosting for ${domainName} (S3 + CloudFront)`,
});

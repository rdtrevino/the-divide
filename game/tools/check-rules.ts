import { checkRules, formatReport, loadRepoInputs } from './check-rules-lib';

const mismatches = checkRules(loadRepoInputs());
console.log(formatReport(mismatches));
if (mismatches.length > 0) {
  process.exit(1);
}

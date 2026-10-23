import {
  buildSalesforceUserIdByEmailSoql,
  escapeSoqlLiteral,
} from './salesforce-auth.service';

describe('buildSalesforceUserIdByEmailSoql', () => {
  it('couvre Email, Email.invalid, Username et Username.preprodcp', () => {
    const soql = buildSalesforceUserIdByEmailSoql(
      'dfioravanti@salonifrancesi.it',
    );
    expect(soql).toContain("Email = 'dfioravanti@salonifrancesi.it'");
    expect(soql).toContain("Email = 'dfioravanti@salonifrancesi.it.invalid'");
    expect(soql).toContain(
      "Username = 'dfioravanti@salonifrancesi.it.preprodcp'",
    );
  });

  it('échappe les apostrophes', () => {
    expect(escapeSoqlLiteral("o'brien@test.com")).toBe("o\\'brien@test.com");
  });
});

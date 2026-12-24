import { suite, test } from 'mocha';
import { checkSuggestionBoundary } from '../mocha-suggestion.test-support.ts';

suite('no-nested-tests hook hoisting', function () {
    const hooks = [
        { interface: 'BDD', names: [ 'before', 'beforeEach', 'after', 'afterEach' ], registration: 'it' },
        { interface: 'TDD', names: [ 'suiteSetup', 'setup', 'teardown', 'suiteTeardown' ], registration: 'test' }
    ];

    for (const mocha of hooks) {
        for (const name of mocha.names) {
            test(`moves the nested test out of ${name}`, function () {
                const nested = `${mocha.registration}('nested', () => {});`;
                checkSuggestionBoundary(
                    'no-nested-tests',
                    `${name}(() => { ${nested} });`,
                    {
                        description: 'Register outside the test or hook.',
                        output: `${name}(() => {  });\n${nested}`
                    },
                    { settings: { mocha: { interface: mocha.interface } } }
                );
            });
        }
    }

    const precedingRegistrations = [ "it('first', () => {});", 'before(() => {});' ];

    for (const preceding of precedingRegistrations) {
        test(`moves the nested test after its own parent when preceded by ${preceding}`, function () {
            checkSuggestionBoundary(
                'no-nested-tests',
                `${preceding} it('outer', () => { it('nested', () => {}); });`,
                {
                    description: 'Register outside the test or hook.',
                    output: `${preceding} it('outer', () => {  });\nit('nested', () => {});`
                },
                {}
            );
        });
    }

    test('moves a test out of all surrounding registrations', function () {
        checkSuggestionBoundary(
            'no-nested-tests',
            "it('outer', () => { before(() => { it('nested', () => {}); }); });",
            {
                description: 'Register outside the test or hook.',
                output: "it('outer', () => { before(() => {  }); });\nit('nested', () => {});"
            },
            {}
        );
    });

    test('keeps the suite terminator after a moved line comment', function () {
        checkSuggestionBoundary(
            'no-nested-tests',
            "describe('suite', () => { it('outer', () => { it('inner', () => {}); // inner\n }); });",
            {
                description: 'Register outside the test or hook.',
                output: "describe('suite', () => { it('outer', () => { \n });\nit('inner', () => {}); // inner\n });"
            },
            {}
        );
    });
});

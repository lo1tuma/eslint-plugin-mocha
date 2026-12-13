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
});

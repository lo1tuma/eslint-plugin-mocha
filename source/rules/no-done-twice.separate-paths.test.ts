import {
    RuleTesterWithoutDuplicateDetection as RuleTester
} from '../rule-tester-without-duplicate-detection.test-support.ts';
import { noDoneTwiceRule } from './no-done-twice.ts';

const ruleTester = new RuleTester();
const fewConditions = 3;
const manyConditions = 6;
const moveInBranch = 'if (ready()) { finish = done; done = other; } finish(); done();';

function createTest(statements: string): string {
    return `it("title", function (done) { let finish = other; ${statements} });`;
}

function createTestWithConditions(count: number, statements: string): string {
    const conditions = Array.from({ length: count }, function (_value, index) {
        return `let alias${index}; if (ready()) { alias${index} = done; }`;
    });
    return createTest([ ...conditions, statements ].join(' '));
}

const resetManyAliases = Array
    .from({ length: manyConditions }, function (_value, index) {
        return `alias${index} = other;`;
    })
    .join(' ');

ruleTester.run('no-done-twice', noDoneTwiceRule, {
    valid: [
        {
            code: createTest('while (ready()) { finish(); finish = done; done = other; }'),
            name: 'allows a callback that is moved to another variable in every iteration'
        },
        {
            code: createTest(moveInBranch),
            name: 'allows calling both variables when the callback was moved in a branch'
        },
        {
            code: createTest(
                'while (ready()) { if (first()) { finish = done; done = other; } finish(); finish = other; }'
            ),
            name: 'allows calling a variable that is cleared in every iteration'
        },
        {
            code: createTest('const hooks = {}; while (ready()) { hooks.end(); hooks.end = done; done = other; }'),
            name: 'allows a callback that is moved to a property in every iteration'
        },
        {
            code: createTestWithConditions(fewConditions, moveInBranch),
            name: 'allows calling both variables after a few other conditional assignments'
        },
        {
            code: createTestWithConditions(
                manyConditions,
                `if (ready()) { other(); }\n${resetManyAliases}\n${moveInBranch}`
            ),
            name: 'allows calling both variables after many other conditional assignments'
        }
    ],
    invalid: [
        {
            code: createTest('while (ready()) { finish(); finish = done; }'),
            errors: [ { messageId: 'unexpectedDoneTwice', line: 1, column: 69, endLine: 1, endColumn: 77 } ],
            name: 'reports a callback that is copied to another variable in every iteration'
        },
        {
            code: createTest('if (ready()) { finish = done; } finish(); done();'),
            errors: [ { messageId: 'unexpectedDoneTwice', line: 1, column: 93, endLine: 1, endColumn: 99 } ],
            name: 'reports calling both variables when the callback was copied in a branch'
        },
        {
            code: createTestWithConditions(
                manyConditions,
                `${resetManyAliases}\nif (ready()) { finish = done; } finish(); done();`
            ),
            errors: [ { messageId: 'unexpectedDoneTwice', line: 2, column: 43, endLine: 2, endColumn: 49 } ],
            name: 'reports calling both variables after many other conditional assignments'
        }
    ]
});

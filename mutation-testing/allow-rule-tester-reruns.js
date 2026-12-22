import { RuleTester } from 'eslint';
import {
    withoutDuplicateDetection
} from '../target/build/source/rule-tester-duplicate-detection.test-support.js';

RuleTester.prototype.run = new Proxy(RuleTester.prototype.run, {
    apply(run, ruleTester, [ name, rule, tests ]) {
        return Reflect.apply(run, ruleTester, [ name, rule, withoutDuplicateDetection(tests) ]);
    }
});

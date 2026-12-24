type MaximumLimit = {
    readonly mode: 'max';
    readonly max: number;
};

type RangeLimit = {
    readonly mode: 'range';
    readonly min: number;
    readonly max: number;
};

export type NumericLimit = MaximumLimit | RangeLimit;

export type LimitViolation = {
    readonly kind: 'aboveMax' | 'outsideRange';
    readonly bound: number;
    readonly data: Readonly<Record<string, string>>;
};

type LimitCheck = (value: number) => LimitViolation | null;

function createMaximumCheck(limit: MaximumLimit): LimitCheck {
    const { max } = limit;

    return function (value) {
        return value > max
            ? { kind: 'aboveMax', bound: max, data: { max: String(max), value: String(value) } }
            : null;
    };
}

function createRangeCheck(limit: RangeLimit): LimitCheck {
    const { min, max } = limit;

    if (min > max) {
        throw new TypeError('`min` must be less than or equal to `max`.');
    }

    return function (value) {
        const nearestAllowedValue = Math.min(Math.max(value, min), max);

        return value === nearestAllowedValue ? null : {
            kind: 'outsideRange',
            bound: nearestAllowedValue,
            data: { max: String(max), min: String(min), value: String(value) }
        };
    };
}

export function createLimitCheck(limit: NumericLimit): LimitCheck {
    return limit.mode === 'max' ? createMaximumCheck(limit) : createRangeCheck(limit);
}

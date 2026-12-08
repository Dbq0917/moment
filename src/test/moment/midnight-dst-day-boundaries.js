import { module, test } from '../qunit';
import moment from '../../moment';

module('midnight DST day boundaries');

var CASES = [
    {
        tz: 'America/Havana',
        gap: [2024, 2, 10],
        previous: '2024-03-09 00:00 -05:00',
        gapLabel: '2024-03-10 01:00 -04:00',
        normal: [2024, 2, 12],
        normalPrevious: '2024-03-11 00:00 -04:00',
        fallback: [2024, 10, 3],
        expectedWeeklyTotal: 812,
    },
    {
        tz: 'America/Sao_Paulo',
        gap: [2018, 10, 4],
        previous: '2018-11-03 00:00 -03:00',
        gapLabel: '2018-11-04 01:00 -02:00',
        normal: [2018, 10, 6],
        normalPrevious: '2018-11-05 00:00 -02:00',
        fallback: [2018, 1, 18],
        expectedWeeklyTotal: 770,
    },
];

function setTimeZone(tz) {
    if (tz === undefined) {
        delete process.env.TZ;
    } else {
        process.env.TZ = tz;
    }
}

function atNoon(parts) {
    return moment(new Date(parts[0], parts[1], parts[2], 12));
}

function atMidnight(parts) {
    return moment(new Date(parts[0], parts[1], parts[2], 0));
}

test('midnight gaps keep day-boundary round trips anchored', function (assert) {
    var originalTZ = process.env.TZ,
        caseIndex,
        testCase,
        gapStart,
        previousStart,
        nominalPrevious,
        normalStart,
        normalPrevious,
        fallbackStart,
        fallbackPrevious,
        weekBack,
        weekExpected,
        monthStart,
        previousMonthEnd;

    try {
        for (caseIndex = 0; caseIndex < CASES.length; caseIndex += 1) {
            testCase = CASES[caseIndex];
            setTimeZone(testCase.tz);

            gapStart = atNoon(testCase.gap).startOf('day');
            assert.equal(
                gapStart.format('YYYY-MM-DD HH:mm Z'),
                testCase.gapLabel,
                testCase.tz + ' skipped midnight opens at the first valid hour'
            );

            previousStart = gapStart.clone().subtract(1, 'day');
            assert.equal(
                previousStart.format('YYYY-MM-DD HH:mm Z'),
                testCase.previous,
                testCase.tz +
                    ' backward day navigation reaches the previous midnight'
            );
            assert.equal(
                previousStart.clone().add(1, 'day').valueOf(),
                gapStart.valueOf(),
                testCase.tz + ' subtract then add returns the same boundary'
            );

            nominalPrevious = atMidnight([
                testCase.gap[0],
                testCase.gap[1],
                testCase.gap[2] - 1,
            ]);
            assert.equal(
                nominalPrevious.add(1, 'day').valueOf(),
                gapStart.valueOf(),
                testCase.tz + ' previous midnight adds to the skipped day start'
            );
            assert.equal(
                nominalPrevious.add(1, 'day').subtract(1, 'day').valueOf(),
                nominalPrevious.valueOf(),
                testCase.tz + ' add then subtract is exact'
            );

            normalStart = atNoon(testCase.normal).startOf('day');
            normalPrevious = normalStart.clone().subtract(1, 'day');
            assert.equal(
                normalPrevious.format('YYYY-MM-DD HH:mm Z'),
                testCase.normalPrevious,
                testCase.tz + ' ordinary days keep their midnight wall time'
            );
            assert.equal(
                normalPrevious.clone().add(1, 'day').valueOf(),
                normalStart.valueOf(),
                testCase.tz + ' ordinary day round trip is exact'
            );

            fallbackStart = atNoon(testCase.fallback).startOf('day');
            fallbackPrevious = fallbackStart.clone().subtract(1, 'day');
            assert.equal(
                fallbackPrevious.clone().add(1, 'day').valueOf(),
                fallbackStart.valueOf(),
                testCase.tz + ' fall-back night round trip is unchanged'
            );

            weekBack = gapStart.clone().subtract(1, 'week');
            weekExpected = atMidnight([
                testCase.gap[0],
                testCase.gap[1],
                testCase.gap[2] - 7,
            ]).startOf('day');
            assert.equal(
                weekBack.valueOf(),
                weekExpected.valueOf(),
                testCase.tz + ' week navigation does not shift the grid'
            );

            monthStart = moment(
                new Date(testCase.gap[0], testCase.gap[1], 1, 12)
            ).startOf('day');
            previousMonthEnd = monthStart.clone().subtract(1, 'day');
            assert.equal(
                previousMonthEnd.date(),
                new Date(testCase.gap[0], testCase.gap[1], 0).getDate(),
                testCase.tz + ' month navigation keeps the correct month end'
            );
        }
    } finally {
        setTimeZone(originalTZ);
    }
});

test('seven day windows reconcile with the monthly total', function (assert) {
    var originalTZ = process.env.TZ,
        caseIndex,
        testCase,
        year,
        month,
        daysInMonth,
        records,
        day,
        weekBoundaries,
        current,
        afterWeek,
        weeklyTotal,
        outsideWeekTotal,
        monthlyStart,
        monthlyEnd,
        monthlyTotal;

    try {
        for (caseIndex = 0; caseIndex < CASES.length; caseIndex += 1) {
            testCase = CASES[caseIndex];
            setTimeZone(testCase.tz);

            year = testCase.gap[0];
            month = testCase.gap[1];
            daysInMonth = new Date(year, month + 1, 0).getDate();
            records = [];

            for (day = 1; day <= daysInMonth; day += 1) {
                records.push({
                    timestamp: new Date(year, month, day, 12).getTime(),
                    amount: day,
                });
            }

            weekBoundaries = [];
            current = atNoon(testCase.gap).startOf('day');
            for (day = 0; day < 7; day += 1) {
                weekBoundaries.push(current.clone());
                records.push({
                    timestamp: current.valueOf(),
                    amount: 100 + day,
                });
                current.add(1, 'day');
            }
            afterWeek = current;
            weeklyTotal = 0;
            outsideWeekTotal = 0;
            monthlyStart = moment(new Date(year, month, 1, 0)).startOf('day');
            monthlyEnd = moment(new Date(year, month + 1, 1, 0)).startOf('day');

            assert.equal(
                weekBoundaries[0].format('YYYY-MM-DD HH:mm Z'),
                testCase.gapLabel,
                testCase.tz +
                    ' weekly iteration starts at the skipped day boundary'
            );
            assert.equal(
                weekBoundaries[1].format('HH:mm'),
                '00:00',
                testCase.tz + ' the next daily cell returns to midnight'
            );

            records.forEach(function (record) {
                var inMonth =
                        record.timestamp >= monthlyStart.valueOf() &&
                        record.timestamp < monthlyEnd.valueOf(),
                    inWeek = false,
                    windowIndex,
                    windowStart,
                    windowEnd;

                if (inMonth) {
                    for (windowIndex = 0; windowIndex < 7; windowIndex += 1) {
                        windowStart = weekBoundaries[windowIndex].valueOf();
                        windowEnd =
                            windowIndex === 6
                                ? afterWeek.valueOf()
                                : weekBoundaries[windowIndex + 1].valueOf();

                        if (
                            record.timestamp >= windowStart &&
                            record.timestamp < windowEnd
                        ) {
                            inWeek = true;
                            weeklyTotal += record.amount;
                            break;
                        }
                    }

                    if (!inWeek) {
                        outsideWeekTotal += record.amount;
                    }
                }
            });

            monthlyTotal = records.reduce(function (total, record) {
                return (
                    total +
                    (record.timestamp >= monthlyStart.valueOf() &&
                    record.timestamp < monthlyEnd.valueOf()
                        ? record.amount
                        : 0)
                );
            }, 0);

            assert.equal(
                weeklyTotal + outsideWeekTotal,
                monthlyTotal,
                testCase.tz +
                    ' seven daily windows and the monthly ledger match'
            );
            assert.equal(
                weeklyTotal,
                testCase.expectedWeeklyTotal,
                testCase.tz +
                    ' weekly opening and daily records are counted once'
            );
        }
    } finally {
        setTimeZone(originalTZ);
    }
});

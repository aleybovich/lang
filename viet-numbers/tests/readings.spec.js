// @ts-check
// numbers-core.js is a copy of Grammar Me's; these readings guard the copy (run in Node, no browser).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../numbers-core.js'), 'utf8'), sandbox);
const Core = sandbox.window.NumbersCore;

test('full readings: northern forms, linh, không trăm after a bigger group', () => {
    const fixtures = [
        [0, 'không'], [5, 'năm'], [10, 'mười'], [11, 'mười một'], [14, 'mười bốn'], [15, 'mười lăm'],
        [20, 'hai mươi'], [21, 'hai mươi mốt'], [24, 'hai mươi tư'], [25, 'hai mươi lăm'], [55, 'năm mươi lăm'],
        [101, 'một trăm linh một'], [105, 'một trăm linh năm'], [110, 'một trăm mười'], [115, 'một trăm mười lăm'],
        [100, 'một trăm'], [1000, 'một nghìn'], [1005, 'một nghìn không trăm linh năm'],
        [1050, 'một nghìn không trăm năm mươi'], [12050, 'mười hai nghìn không trăm năm mươi'],
        [1000000, 'một triệu'], [1005000, 'một triệu không trăm linh năm nghìn'],
        [1000000000, 'một tỉ'], [10500000000, 'mười tỉ năm trăm triệu'],
    ];
    for (const [n, w] of fixtures) expect(Core.toWords(n), `toWords(${n})`).toBe(w);
});

test('short readings', () => {
    expect(Core.shortWords(21, 'tens')).toBe('hai mốt');
    expect(Core.shortWords(35, 'tens')).toBe('ba lăm');
    expect(Core.shortWords(120, 'hundreds')).toBe('trăm hai');
    expect(Core.shortWords(150, 'hundreds')).toBe('trăm rưỡi');
    expect(Core.shortWords(230, 'hundreds')).toBe('hai trăm ba');
    expect(Core.shortWords(1100, 'thousands')).toBe('nghìn mốt');
    expect(Core.shortWords(2400, 'thousands')).toBe('hai nghìn tư');
    expect(Core.shortWords(120, 'tens')).toBeNull(); // not unlocked at that level
});

test('numbers.json milestones all build an engine and start', () => {
    const { milestones } = JSON.parse(fs.readFileSync(path.join(__dirname, '../numbers.json'), 'utf8'));
    expect(milestones.length).toBeGreaterThan(0);
    milestones.forEach((m, i) => {
        const e = Core.create(milestones, milestones.slice(0, i).map(x => x.id));
        expect(e.firstOpen(), m.id).toBe(i);
        e.startMilestone(i);
        expect(e.current().kind).toBe('present');
    });
});

test('build tiles deal the other form of a changing word once it has been met', () => {
    const { milestones } = JSON.parse(fs.readFileSync(path.join(__dirname, '../numbers.json'), 'utf8'));
    const at = id => milestones.findIndex(m => m.id === id);
    const teens = Core.create(milestones, []);
    teens.startMilestone(at('10-19'));
    expect(teens.buildTiles(15)).toContain('năm');
    expect(teens.buildTiles(15)).not.toContain('mươi'); // not met until 20 – 99
    const tens = Core.create(milestones, []);
    tens.startMilestone(at('20-99'));
    expect(tens.buildTiles(21)).toEqual(expect.arrayContaining(['một', 'mười']));
    expect(tens.buildTiles(24)).toContain('bốn');
});

/**
 * Add newly detected semantic classes while preserving previously discovered entries and order.
 *
 * @param {Array<{ id: number, name: string, color: number[] }>} knownEntries - Classes already seen.
 * @param {Array<{ id: number, name: string, color: number[] }>} nextEntries - Classes in the new frame.
 * @returns {Array<{ id: number, name: string, color: number[] }>} The cumulative class list.
 *
 * @example
 * const known = [{ id: 1, name: "road", color: [1, 2, 3] }];
 * mergeSemanticClassEntries(known, [{ id: 2, name: "car", color: [4, 5, 6] }]);
 * // [{ id: 1, name: "road", color: [1, 2, 3] }, { id: 2, name: "car", color: [4, 5, 6] }]
 */
export const mergeSemanticClassEntries = (knownEntries, nextEntries) => {
    const knownIds = new Set(knownEntries.map(({ id }) => id));
    const additions = [];
    nextEntries.forEach((entry) => {
        if (knownIds.has(entry.id)) return;
        knownIds.add(entry.id);
        additions.push(entry);
    });

    return additions.length > 0 ? [...knownEntries, ...additions] : knownEntries;
};

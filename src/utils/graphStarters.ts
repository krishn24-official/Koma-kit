/**
 * Ready-made charts to start from: the right chart type, number style and options already
 * set, with made-up numbers (said so under the title) to type over.
 */
import { createId } from '@/utils/id';
import { DEFAULT_LOOK, type GraphData, type GraphLook } from '@/utils/graph';

export interface GraphStarter {
  id: string;
  name: string;
  description: string;
  make: () => { data: GraphData; look: GraphLook };
}

const MADE_UP = 'Made-up numbers: type your own in the Data tab';

const table = (series: string[], rows: Array<[string, Array<string | number>]>): GraphData => ({
  series,
  rows: rows.map(([label, values]) => ({
    id: createId(),
    label,
    values: series.map((_, i) => (values[i] === undefined ? '' : String(values[i]))),
  })),
});

const days = (n: number) => Array.from({ length: n }, (_, i) => `Day ${i + 1}`);

/** Daily takings of made-up films: added up, they overtake each other along the way. */
const RACE: Array<[string, number[]]> = [
  ['Film A', [50, 40, 30, 22, 16, 12, 9, 7, 5, 4]],
  ['Film B', [20, 28, 35, 38, 36, 32, 28, 24, 20, 16]],
  ['Film C', [35, 30, 26, 24, 22, 21, 20, 19, 18, 17]],
  ['Film D', [10, 15, 22, 30, 40, 45, 42, 38, 30, 25]],
  ['Film E', [28, 20, 15, 12, 10, 8, 6, 5, 4, 3]],
  ['Film F', [15, 18, 20, 21, 22, 23, 24, 25, 26, 27]],
  ['Film G', [8, 10, 12, 14, 16, 18, 20, 22, 24, 26]],
];

export const GRAPH_STARTERS: GraphStarter[] = [
  {
    id: 'box-office',
    name: 'Day-wise box office',
    description: 'One movie, day by day, with the change and total',
    make: () => ({
      data: table(days(7), [['Movie', [52, 47, 58, 31, 24, 21, 19]]]),
      look: {
        ...DEFAULT_LOOK,
        type: 'column',
        title: 'Day-wise box office',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        showChange: true,
        showTotal: true,
        growStyle: 'oneByOne',
      },
    }),
  },
  {
    id: 'views',
    name: 'Views per episode',
    description: 'Episodes along the bottom, up or down from the one before',
    make: () => ({
      data: table(
        ['Views'],
        [
          ['Episode 1', ['1.2M']],
          ['Episode 2', ['980K']],
          ['Episode 3', ['1.05M']],
          ['Episode 4', ['1.4M']],
          ['Episode 5', ['1.65M']],
          ['Episode 6', ['2.1M']],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'column',
        title: 'Views per episode',
        subtitle: MADE_UP,
        showChange: true,
      },
    }),
  },
  {
    id: 'poll',
    name: 'Poll results',
    description: 'Votes as a donut with each share',
    make: () => ({
      data: table(
        ['Votes'],
        [
          ['Option A', [482]],
          ['Option B', [268]],
          ['Option C', [150]],
          ['Option D', [64]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'donut',
        title: 'Poll results',
        subtitle: 'Made-up votes: type your own in the Data tab',
        numberStyle: 'full',
      },
    }),
  },
  {
    id: 'ranking',
    name: 'Top ranking',
    description: 'Biggest first, as bars with room for long names',
    make: () => ({
      data: table(
        ['Collection'],
        [
          ['Film A', [1250]],
          ['Film B', [985]],
          ['Film C', [870]],
          ['Film D', [742]],
          ['Film E', [610]],
          ['Film F', [524]],
          ['Film G', [418]],
          ['Film H', [377]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'bar',
        title: 'Top grossing films',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        sort: 'desc',
      },
    }),
  },
  {
    id: 'race',
    name: 'Bar chart race',
    description: 'Daily numbers added up, bars overtaking each other',
    make: () => ({
      data: table(
        days(RACE[0]![1].length),
        RACE.map(([label, daily]) => [label, daily]),
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'race',
        title: 'Box office race',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        cumulative: true,
      },
    }),
  },
  {
    id: 'line-race',
    name: 'Line race',
    description: 'Lines growing day by day, names at their heads',
    make: () => ({
      data: table(
        days(RACE[0]![1].length),
        RACE.slice(0, 4).map(([label, daily]) => [label, daily]),
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'linerace',
        title: 'Box office, day by day',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        cumulative: true,
      },
    }),
  },
  {
    id: 'milestone',
    name: 'Milestone counter',
    description: 'One big number counting up, with a poster',
    make: () => ({
      data: table(['Collection'], [['Movie', [1000]]]),
      look: {
        ...DEFAULT_LOOK,
        type: 'counter',
        shape: 'story',
        title: 'Fastest to ₹1,000 Cr',
        subtitle: 'Made-up number: type your own in the Data tab',
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        growSeconds: 3.5,
      },
    }),
  },
  {
    id: 'top-10',
    name: 'Top 10 table',
    description: 'A ranked list with posters and place changes',
    make: () => ({
      data: table(
        ['This week', 'Last week'],
        [
          ['Film A', [86, 40]],
          ['Film B', [74, 92]],
          ['Film C', [61, 55]],
          ['Film D', [48, '']],
          ['Film E', [39, 30]],
          ['Film F', [31, 44]],
          ['Film G', [26, 18]],
          ['Film H', [20, 22]],
          ['Film I', [14, 10]],
          ['Film J', [9, 12]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'table',
        shape: 'portrait',
        title: 'Top 10 this week',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        sort: 'desc',
        showChange: true,
        growStyle: 'oneByOne',
        itemSeconds: 0.5,
      },
    }),
  },
  {
    id: 'versus',
    name: 'Head to head',
    description: 'Two films face each other, day by day',
    make: () => ({
      data: table(days(7), [
        ['Film A', [52, 47, 58, 31, 24, 21, 19]],
        ['Film B', [44, 50, 61, 28, 26, 18, 15]],
      ]),
      look: {
        ...DEFAULT_LOOK,
        type: 'versus',
        title: 'First week, head to head',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        showTotal: true,
        growStyle: 'oneByOne',
      },
    }),
  },
  {
    id: 'goal',
    name: 'Progress ring',
    description: 'How close to a target, like the ₹1,000 Cr club',
    make: () => ({
      data: table(['Collection'], [['Movie', [780]]]),
      look: {
        ...DEFAULT_LOOK,
        type: 'ring',
        title: 'Road to ₹1,000 Cr',
        subtitle: 'Made-up number: type your own in the Data tab',
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        target: '1000',
        targetLabel: '₹1,000 Cr',
        growSeconds: 3.5,
      },
    }),
  },
  {
    id: 'review',
    name: 'Score card',
    description: 'A review: scores as bars or stars, with a poster',
    make: () => ({
      data: table(
        ['Score'],
        [
          ['Story', [8.5]],
          ['Acting', [9]],
          ['Music', [9.5]],
          ['Visuals', [8]],
          ['Pacing', [7]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'score',
        shape: 'portrait',
        title: 'My review',
        subtitle: 'Made-up scores: type your own in the Data tab',
        showTotal: true,
        growStyle: 'oneByOne',
        itemSeconds: 0.5,
      },
    }),
  },
  {
    id: 'share',
    name: 'Share blocks',
    description: 'Each one’s part of the whole, as blocks',
    make: () => ({
      data: table(
        ['Collection'],
        [
          ['Film A', [420]],
          ['Film B', [260]],
          ['Film C', [185]],
          ['Film D', [120]],
          ['Film E', [95]],
          ['Film F', [70]],
          ['Film G', [48]],
          ['Film H', [30]],
          ['Film I', [22]],
          ['Film J', [15]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'treemap',
        title: 'Box office this month',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        showTotal: true,
      },
    }),
  },
  {
    id: 'budget',
    name: 'Budget vs collection',
    description: 'Hit or flop: each film by its budget and collection',
    make: () => ({
      data: table(
        ['Budget', 'Collection'],
        [
          ['Film A', [250, 820]],
          ['Film B', [400, 610]],
          ['Film C', [180, 140]],
          ['Film D', [90, 310]],
          ['Film E', [300, 330]],
          ['Film F', [60, 45]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'verdict',
        title: 'Hit or flop?',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        growStyle: 'oneByOne',
      },
    }),
  },
  {
    id: 'calendar',
    name: 'Calendar',
    description: 'A month of daily numbers, the best day ringed',
    make: () => ({
      data: table(
        ['Views'],
        Array.from({ length: 31 }, (_, i): [string, number[]] => {
          const weekend = [5, 6].includes((i + 1) % 7);
          return [
            `${i + 1} Dec`,
            [Math.round((weekend ? 90 : 55) + 30 * Math.sin(i / 3) + i * 1.5)],
          ];
        }),
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'calendar',
        shape: 'portrait',
        title: 'Daily views in December',
        subtitle: MADE_UP,
        suffix: 'K',
        numberStyle: 'full',
        showTotal: true,
        growStyle: 'oneByOne',
        itemSeconds: 0.15,
      },
    }),
  },
  {
    id: 'rank',
    name: 'Weekly places',
    description: 'Places week by week as crossing lines: who climbed, who fell',
    make: () => ({
      data: table(
        ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6'],
        [
          ['Show A', [1, 1, 2, 3, 4, 5]],
          ['Show B', [4, 2, 1, 1, 1, 2]],
          ['Show C', [2, 3, 3, 2, 3, 3]],
          ['Show D', [6, 5, 4, 4, 2, 1]],
          ['Show E', [3, 4, 5, 6, 6, 6]],
          ['Show F', [5, 6, 6, 5, 5, 4]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'rank',
        title: 'Top shows, week by week',
        subtitle: MADE_UP,
        numberStyle: 'full',
        growSeconds: 4,
      },
    }),
  },
  {
    id: 'world',
    name: 'Overseas collection',
    description: 'A world map shaded by each country’s number',
    make: () => ({
      data: table(
        ['Gross'],
        [
          ['USA', [42]],
          ['GCC', [35]],
          ['UK', [18]],
          ['Australia', [12]],
          ['Canada', [9]],
          ['Malaysia', [5]],
          ['Singapore', [4]],
          ['Germany', [3]],
          ['Nepal', [2.5]],
          ['New Zealand', [2]],
        ],
      ),
      look: {
        ...DEFAULT_LOOK,
        type: 'map',
        title: 'Overseas box office',
        subtitle: MADE_UP,
        prefix: '₹',
        suffix: ' Cr',
        numberStyle: 'full',
        showTotal: true,
        growStyle: 'oneByOne',
        itemSeconds: 0.35,
      },
    }),
  },
  {
    id: 'countdown',
    name: 'Countdown',
    description: 'Days to a release, with the poster, flipping down in the video',
    make: () => {
      const day = new Date(Date.now() + 30 * 86_400_000);
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      return {
        data: table(['Value'], [['Your movie', []]]),
        look: {
          ...DEFAULT_LOOK,
          type: 'countdown',
          shape: 'portrait',
          title: 'Coming soon',
          subtitle: '',
          releaseDate: iso,
          countStyle: 'flip',
          growSeconds: 3,
        },
      };
    },
  },
  {
    id: 'blank',
    name: 'Blank',
    description: 'An empty table to fill in',
    make: () => ({
      data: table(
        ['Value'],
        [
          ['', []],
          ['', []],
          ['', []],
        ],
      ),
      look: { ...DEFAULT_LOOK, title: '', subtitle: '' },
    }),
  },
];

export const starterById = (id: string): GraphStarter =>
  GRAPH_STARTERS.find((s) => s.id === id) ?? GRAPH_STARTERS[GRAPH_STARTERS.length - 1]!;

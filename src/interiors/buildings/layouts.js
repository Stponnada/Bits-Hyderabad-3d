// Corridors of every building you can walk into. Data only.
//
// Coordinates are the building's own axes: campus x/z turned by `angle` radians, p = x cos + z sin, q = -x sin + z cos.
// A corridor is [p0, q0, p1, q1, half width?]. Ends that stop inside another corridor join it; the others run on to the
// outside wall and get a door (ground floor) or a window (upstairs). Lines follow the wings in public/campus.json;
// apart from the Admin Block's neighbours the positions are inferred from the outline, not read from drawings.
//
// To give a building its own room: add it to `rooms` with the room's id and roughly where its door should be.
//   { id, at: [p, q] }              the room module is placed behind a corridor door (it needs `door`, see rooms/csis-lab.js)
//   { id, at: [p, q], link: true }  the door leads to a room that is drawn on its own (a hall, the library)
//   { id, end: [p, q] }             the end of the corridor nearest to this point leads to another interior
// `porch`: corridor ends where the campus model already shows a front door. `outset`: how far the cladding stands off the wall.
const D = Math.PI / 180;
export const PROFILES = {
  academic: { half: 1.3, h: 3.1, storey: 3.6, rooms: ['classroom', 'faculty', 'faculty', 'classroom', 'office', 'classroom', 'faculty', 'faculty', 'faculty'], small: ['faculty'], style: 'academic', word: 'Room' },
  hostel: { half: 1.0, h: 2.9, storey: 3.3, rooms: ['hostel'], small: ['hostel'], style: 'hostel', word: 'Room' },
  // Valmiki, Vishwakarma, Gautam and Malviya Bhavan have larger rooms shared by two; every other hostel has singles
  shared: { half: 1.0, h: 2.9, storey: 3.3, rooms: ['double'], small: ['double'], style: 'hostel', word: 'Room' },
  sports: { half: 1.45, h: 3.2, storey: 3.7, rooms: ['office', 'faculty'], small: ['faculty'], style: 'sports', word: 'Room' },
  public: { half: 1.2, h: 3.0, storey: 3.5, rooms: ['office', 'faculty', 'classroom'], small: ['faculty'], style: 'academic', word: 'Room' },
  home: { half: 0.9, h: 2.9, storey: 3.3, rooms: ['living', 'hostel', 'hostel'], small: ['hostel'], variants: { hostel: 'kept' }, style: 'hostel', word: 'Room' },
};

PROFILES.nab = { ...PROFILES.academic, style: 'nab' };

export const LAYOUTS = {
  5372151: { name: 'Academic Block', profile: 'academic', angle: 0.45, corridors: [
    [-140, -233, -140, -177.6], [-108.8, -233, -108.8, -171], [-140, -228, -108.8, -228], [-176.4, -177.6, -108.8, -177.6],              // north wings
    [-176.4, -183, -176.4, -115.1], [-145, -177.6, -145, -116], [-176.4, -121.4, -145, -121.4],
    [-296, -126.5, -203, -126.5], [-290, -126.5, -290, -97], [-203, -126.5, -203, -113], [-203, -120.7, -176.4, -120.7], [-247, -194, -247, -126.5],     // lawns, west and north sides
    [-301, -36.5, -203, -36.5], [-290, -61, -290, -36.5], [-203, -64, -203, -29], [-203, -43.6, -145, -43.6], [-247.5, -36.5, -247.5, -9],  // lawns, south side
    [-176.4, -48.5, -176.4, 24], [-145, -48, -145, 12], [-176.4, 12, -141, 12],                                                           // south wings
    [-141, 12, -141, 68], [-109, 7, -109, 68], [-141, 24, -109, 24], [-125, 24, -125, 65], [-141, 52, -109, 52],
  ], rooms: [
    { id: 'campus-kitchen', at: [-284, -36.5], link: true },
    { id: 'incubator', at: [-291, -126.5], link: true },
    { id: 'lecture-east', at: [-236, -36.5], link: true, side: 1 },
    { id: 'lecture-west', at: [-258, -36.5], link: true, side: 1 },
    { id: 'csis-lab', at: [-176.4, -165] }, { id: 'supercomputer', at: [-145, -150] }, { id: 'mechanical-lab', at: [-140, -200] }, { id: 'chemistry-lab', at: [-260, -36.5] },
    { id: 'physics-lab', at: [-270, -126.5] }, { id: 'central-computing-lab', at: [-140, -215] }, { id: 'library', at: [-233, -126.5], link: true },
    { id: 'plan-admin', end: [-176.4, -115.1], name: 'Admin Block', spawn: { x: 0, y: 0, z: -31.9, yaw: Math.PI } },
    { id: 'plan-admin', end: [-176.4, -48.5], name: 'Admin Block', spawn: { x: 0, y: 0, z: 31.9, yaw: 0 } },
  ] },
  20022715: { name: 'New Academic Block', profile: 'nab', variants: { classroom: 'nab' }, outset: 0.5, porch: [[-373.5, -134], [-373.5, -4.6]], angle: 28 * D, corridors: [
    [-470.6, -153, -470.6, -119.5], [-470.6, -147.5, -441, -147.5], [-444, -147.5, -444, -115], [-470.6, -119.5, -465.4, -119.5, 1.1], [-465.4, -119.5, -465.4, -16.5, 1.1],
    [-470.6, -95, -445, -95], [-470.6, -46, -445, -46], [-444, -134, -421, -134, 0.9],
    [-421, -148, -421, -115], [-421, -147.6, -389, -147.6], [-395.2, -152, -395.2, -115], [-421, -120.4, -389, -120.4], [-412.5, -120.4, -412.5, -83], [-395.2, -134, -374, -134],
    [-470.6, -22, -470.6, 15], [-470.6, -16.5, -441, -16.5], [-445.4, -16.5, -445.4, 10], [-470.6, 9.2, -441, 9.2], [-445.4, -3.6, -421, -3.6, 0.9],
    [-421, -22, -421, 10], [-421, 10.2, -388, 10.2], [-421, -17.2, -389, -17.2], [-395, -22, -395, 13], [-395, -4.5, -374, -4.5], [-412.4, -55, -412.4, -17.2],
  ] },
  5372148: { name: 'Vyas Bhavan', profile: 'hostel', porch: [[178.5, -208.9]], angle: 26 * D, corridors: [[179, -208.9, 247, -208.9], [192.5, -242, 192.5, -155], [192.5, -236.9, 210, -236.9], [239.3, -217, 239.3, -155], [185, -162.7, 247, -162.7]] },
  5372149: { name: 'Shankar Bhavan', profile: 'hostel', porch: [[117.5, -211.5]], angle: 27 * D, corridors: [[48, -211.5, 117, -211.5], [57, -219, 57, -157], [103.5, -240.5, 103.5, -158], [85, -240.5, 108, -240.5], [49, -165.1, 112, -165.1]] },
  5372152: { name: 'Gandhi, Meera & Ganga Bhavan', profile: 'hostel', angle: 25 * D, corridors: [
    [184, -6.45, 246, -6.45], [191, -15, 191, 69], [238.5, -14, 238.5, 48], [176, 40, 246, 40], [183.5, 69, 268, 69], [213.8, 40, 213.8, 116], [261, 62, 261, 124], [183, 116, 268, 116],
    [187.6, 116, 187.6, 198], [211.8, 116, 211.8, 144.5], [174, 144.5, 243, 144.5], [235, 138, 235, 198], [180, 191.75, 242, 191.75]] },
  5372153: { name: 'Krishna, Ram & Budh Bhavan', profile: 'hostel', angle: 26 * D, corridors: [
    [52, -10.5, 115, -10.5], [59.6, -18, 59.6, 44], [107.2, -18, 107.2, 65], [52, 36, 121, 36], [45, 65, 112, 65], [83.3, 36, 83.3, 141], [45, 112, 112, 112], [107.2, 112, 107.2, 195], [51, 141, 121, 141], [59, 134, 59, 195], [51, 187.8, 115, 187.8]] },
  19221996: { name: 'Vishwakarma Bhavan', profile: 'shared', angle: 28 * D, corridors: [[203, -298, 278, -298], [209.4, -298, 209.4, -248.3], [207, -248.3, 273, -248.3], [273, -306, 273, -203], [239.4, -306, 239.4, -298]] },
  19222558: { variants: { double: 'valmiki' }, rooms: [
    { id: 'valmiki-common', at: [29, -300.6], link: true },
    { id: 'valmiki-wash', at: [15, -290], link: true },
  ], name: 'Valmiki Bhavan', profile: 'shared', angle: 27 * D, corridors: [[8, -300.6, 82, -300.6], [13.4, -307, 13.4, -240], [76.6, -307, 76.6, -235], [8, -246.4, 81.4, -246.4], [45.7, -306, 45.7, -300.6]] },
  1259626110: { name: 'Gautam Bhavan', profile: 'shared', angle: 26 * D, corridors: [[295, 57.5, 295, 116], [272, 61.4, 295, 61.4], [272, 112, 295, 112]] },
  1393072296: { name: 'Malviya Bhavan', profile: 'shared', angle: 27 * D, corridors: [[249, 134.5, 299, 134.5], [293.3, 130, 293.3, 188], [250, 183, 293.3, 183], [293.3, 147.1, 298.8, 147.1]] },
  5372157: { rooms: [
    { id: 'badminton', at: [331, 146], link: true },
    { id: 'table-tennis', at: [329, 163], link: true },
    { id: 'billiards', at: [329, 178], link: true },
    { id: 'gym', at: [364, 158], link: true, level: 1 },
  ], name: 'Student Activity Centre', profile: 'sports', angle: 26 * D, corridors: [[326, 146, 364, 146], [329, 146, 329, 192], [364, 146, 364, 192], [321.5, 183, 372, 183]] },
  5372150: { name: 'Connaught Place', profile: 'public', angle: 26 * D, corridors: [[322.5, -12, 363.8, -12], [327.2, -12, 327.2, 27], [363.8, -12, 363.8, 31], [327.2, 27, 367, 27]] },
};

// Where the sun (or moon) stands at each time of day: elevation and compass bearing in degrees. Shared by the campus
// sky and by the rooms, whose windows let it in only when they face it.
export const SUN = { day: { el: 54, az: 145 }, evening: { el: 11, az: 258 }, night: { el: 46, az: 205 } };
const R = Math.PI / 180;
/** Unit vector towards the sun in campus axes (x east, y up, z south). */
export const sunVector = ({ el, az }) => [Math.sin(az * R) * Math.cos(el * R), Math.sin(el * R), -Math.cos(az * R) * Math.cos(el * R)];

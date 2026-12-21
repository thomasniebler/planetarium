# Solar diagnostics

Open `/?diagnostics` or enable **Solar system → Physics → Physics diagnostics**.
The focused body's panel shows signed energy drift and the norm of the angular
momentum vector change. Both are relative to the baseline when enabled.
An initial value of zero makes the corresponding ratio undefined.

The totals use the inertial simulation frame, solar masses, AU and days.
Potential energy uses the same softening as the force calculation. Changing
gravity or mass, adding the guest star, jumping in time and merging bodies
start a new baseline. A merger can dissipate energy and transfer orbital
angular momentum into spin, which the model does not track. Reset drift
manually to compare a shorter interval.

Try `/?diagnostics&sun2`. The HUD shows the latest three events from a
64-entry history. Times are days from J2000. Collisions come from the
integrator. Other events are sampled once per advancing frame for planets,
so short transitions can be missed. Eccentricity alerts start at 0.9 and
rearm below 0.85. Positive or zero heliocentric orbital energy with outward
motion suggests escape. Negative energy relative to the guest while unbound
from the Sun suggests capture. Both are instantaneous two-body estimates.
A later encounter can reverse either result. Reversing time records crossings
in playback order and cannot undo a merger. Changing dates clears the history.

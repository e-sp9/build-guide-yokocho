---
title: "Omnis Build Guide"
hardware: "A-5.12.0-35deg"
status: prototype
---

Omnis is a 39-key wireless split keyboard. The left hand has a horizontal dial and 3 keys at the corner, and the right hand has a 55 mm trackball at the corner. Each hand runs on 1 AA cell.

This guide covers the full build in order: preparing the 3D-printed case, soldering the boards, powering them for the first time and installing them in the case. It assumes that the M2 insert nuts are already pressed into the case parts. Everything you can do before the boards arrive is in Phase 1.

![Front view from above of the 50° split pair in solid black. A horizontal dial and three keys face the matching dark 55 mm trackball in its octagonal bezel.](./images/fig-01-hero.webp)

Figure 1. The finished Omnis. Both hands are tilted 50°, with the dial and the trackball at the inner corners. All 39 caps, including the voice input cap, are the same color.

| Item | Details |
| --- | --- |
| Keys | 39 (21 left, 18 right) |
| Key pitch | 17 mm |
| Switches | Kailh Choc V2 (hot-swap sockets) |
| Case | A-5.12.0-35deg |
| Outer size of each hand | 110.5 wide × 99.5 deep × 82.45 mm high |
| Firmware | RMK 0.9.0 |
| Connections | BLE between the hands, BLE or USB to the computer |
| Power | 1 AA cell per hand, or USB |

The case and boards are prototypes that have passed the design checks. The wireless link between the hands, key and dial input, trackball tracking and battery life are still being confirmed on real hardware. If a measurement falls outside the range in a table, do not move on to the next step.

The product page is at [e-sp9.dev/omnis](https://e-sp9.dev/omnis). The case files and firmware are in [omnis-keyboard on GitHub](https://github.com/e-sp9/omnis-keyboard).

## Build overview

| Phase | Work | State when finished |
| --- | --- | --- |
| Phase 1 | Work before the boards arrive | The insert threads have been checked, the support balls are in, and the case has been test-fitted |
| Phase 2 | Inspecting and soldering the boards | All 9 boards of 7 types and the harnesses are ready and have passed the unpowered checks |
| Phase 3 | First power-up and flashing | Voltages, keys and the link between the hands have been checked on the bench |
| Phase 4 | Installing everything in the case | The base screws are tightened |
| Phase 5 | Finishing and first use | Caps, ball and cells are fitted and the keyboard works |

### Where to stop before the boards arrive

Parts marked "Test fit only" or "Stop" have to be removed or realigned when the boards and wiring go in. Tightening them early means doing the work again, and it can damage the plastic holes and clips.

| Part | Before the boards arrive | Reason |
| --- | --- | --- |
| Threads of the 32 installed inserts | Finish | You can check without the boards that a screw goes in by hand and that no nut turns with it |
| 3 support balls in the cup | Finish | They need no glue, and you can test how the ball rolls |
| Upper shells and lower bases | Test fit only | The base screws go into inserts, so they can be retightened. The case has to open to take the boards |
| Right cup | Test fit only | Nothing holds it until the lower base is closed |
| 4 stepped keys | Test fit only | The main boards keep them from falling out |
| Final battery cradles | Stop | Their 8 screws cut straight into plastic holes. The battery lug boards `07L·R LUG` and wiring go in first |
| Left octagonal frame | Stop | Its rear clips lock onto the control module. To remove it you have to open the clips from inside the upper shell |
| Dial | Stop | It is pressed on after the encoder board `05L ENC` is fixed to its retainer |
| Power sliders | Stop | The rear USB boards `03L·R USB` keep them in place |
| 39 switches | Stop | They plug into the sockets on the boards |
| Weights and rubber feet | Stop | The weights go in after the wiring, and the feet go on after the base screws are tightened |

## Safety rules

1. While a real cell is connected, the only work allowed on a board is closing the battery leads and jumpers. Cut copper and solder test leads before you connect the cell. During a test, switch connections at the far ends of the leads, away from the board.
2. If you see smoke or fire, move away and call the fire department immediately (119 in Japan). Never touch the cell or the boards.
3. Start every reverse-polarity test, protection test and first power-up with the current limited. Without a bench supply, connect 1 AA cell in series with a 1 kΩ resistor and a multimeter on its mA range. With a bench supply, use the settings in the next table.

| Test | Voltage | Current limit |
| --- | --- | --- |
| Battery-side polarity and reverse connection | 1.50 V | 10 mA |
| Starting from the battery side | 1.50 V | 300 mA |
| USB-side power | 5 V | 100 mA |

If the current limit trips, do not raise it. Switch the power off and find the cause. Do the same if you notice heat, a smell or a voltage outside its range.

Fuse F1 protects only the wiring from F1 to the main board. A short between the positive contact and F1 will not blow the fuse. Insulation and secure wire routing protect that section.

The optical sensor in the right hand uses a laser. Do not power the board that carries the sensor until the lens, ball and cup are all installed in the case. Do not power it with the ball removed, and do not look into the opening.

## Parts list

### 3D-printed parts

The [3MF folder in omnis-keyboard](https://github.com/e-sp9/omnis-keyboard/tree/main/case/a/3mf) holds files for 27 build plates. To make a complete new case, print each of the 13 files marked "Main" 1 time. In Bambu Studio, choose "Open as project" to keep the saved orientation, part count and wall settings. If you import only the geometry, these settings are lost.

Some file names contain silver or copper, but you can print the whole case and every cap, including the voice input cap, in plain black or plain white. The figures show everything in black.

| File | Parts | Count | Type |
| --- | --- | ---: | --- |
| 01a_silver_left_base.3mf | Left upper shell | 1 | Main |
| 01b_silver_right_base.3mf | Right upper shell | 1 | Main |
| 02a_black_left_plate.3mf | Left plate | 1 | Main |
| 02b_black_right_plate.3mf | Right plate | 1 | Main |
| 02c_black_left_foot.3mf | Left lower base | 1 | Main |
| 02d_black_right_foot.3mf | Right lower base | 1 | Main |
| 02e_black_battery_parts.3mf | Battery lids, battery cradles and leaf springs for both hands | 6 | Main |
| 03_black_corner.3mf | Left control module, left encoder retainer | 2 | Main |
| 03b_black_control_frame.3mf | Left octagonal frame | 1 | Main |
| 04_black_small.3mf | 6 stepped keys, 4 power sliders, 2 window-frame clamps, 2 left board retainers, 1 dial | 15 | Main |
| 05_black_cap_delta.3mf | 2 1.25u caps, 2 1u caps (only when reusing A-5.5.2 caps) | 4 | Upgrade |
| 06a_black_caps.3mf | 34 1u caps, 2 1.75u caps, 2 1.25u caps | 38 | Main |
| 06b_copper_voice.3mf | Voice input cap | 1 | Main |
| 06c_black_ball_cup.3mf | Right cup, right octagonal bezel | 2 | Main |
| 07a_black_insert_fit.3mf | Insert fit (not used in this guide) | 1 | Test piece |
| 07b_black_rear_fit.3mf | Rear openings and power slider | 1 | Test piece |
| 07c_black_dial_fit.3mf | Dial fit | 1 | Test piece |
| 07d_black_fit.3mf | Switch holes | 1 | Test piece |
| 07e_black_cap_fit.3mf | Cap stems | 1 | Test piece |
| 07f_silver_roof_fit.3mf | Left upper shell roof | 1 | Test piece |
| 07g_silver_web_fit.3mf | Left upper shell rib | 1 | Test piece |
| 07h_black_battery_fit.3mf | Battery bay test stand, left battery lid, battery cradle, leaf spring | 4 | Test piece |
| 07i_black_ball_bezel_fit.3mf | Test cup, right octagonal bezel | 2 | Test piece |
| 07j_black_corner_fit.3mf | Octagonal frame clips and catches, reflective face, top | 4 | Test piece |
| 07k_silver_seam_fit.3mf | Seam between upper shell and lower base | 2 | Test piece |
| 08a_black_left_mock.3mf | Mock-ups of the left main board, left corner board and encoder | 3 | Mock-up |
| 08b_black_right_mock.3mf | Mock-ups of the right main board, optical board, sensor, 2 rear boards and 2 AA cells | 7 | Mock-up |

![Exploded view in solid black. Plates sit outside the upper shells, with the control module, frame, bezel and cup between them and the lower bases below. A detail shows a brass insert level with its seat.](./images/fig-02-case-exploded.webp)

Figure 2. The parts of the left and right cases. The numbers match the start of the 3MF file names, and the M2 insert nuts are already installed. The left control module and the right cup go in from inside the upper shells, and the octagonal frame and bezel attach from the outside.

### Boards

There are 7 types of board, and a keyboard uses 9 of them. Every board carries a white marking with a number and a name, such as `01L MAIN`. After the number, `L` means left hand, `R` means right hand and `L·R` means the board fits either hand. This guide gives the marking next to the name of each board. "Pre-assembled" is the number of parts already fitted when the boards are ordered with assembly.

| Board | Marking | Marked side | Per keyboard | Pre-assembled (per board) | You fit (per board) | Role |
| --- | --- | --- | ---: | ---: | --- | --- |
| Left main board | `01L MAIN` | Front and back | 1 | 107 | 18 sockets, 1 LED | 18 left keys, wireless, sending to the computer |
| Right main board | `02R MAIN` | Front and back | 1 | 129 | 18 sockets, 1 LED | 18 right keys, wireless, trackball power and data |
| Rear USB board | `03L·R USB` | Back | 2 | 20 | None | USB-C, input protection, power switch |
| Left corner board | `04L CORNER` | Front and back | 1 | 4 | 3 sockets | 3 corner keys and the encoder connection |
| Left encoder board | `05L ENC` | Back | 1 | 1 | None | Encoder for the horizontal dial |
| Right optical board | `06R OPT` | Front and back | 1 | 10 | 1 optical sensor | Trackball tracking |
| Battery lug board | `07L·R LUG` | Back | 2 | 0 | 1 fuse | Fuse on the positive side |

Tell the front from the back as follows.

- On `01L MAIN` and `02R MAIN`, the side with the white connectors and small parts is the back.
- `04L CORNER`, `05L ENC` and `06R OPT` are marked `F` on the front and `B` on the back.
- `03L·R USB`, `05L ENC` and `07L·R LUG` have their names on the back only. Once the board is installed, the name is hidden or hard to read, so check it before the board goes into the case.

The back of every board also carries the `OMNIS` logo, `e-sp9.dev` and `REV.0`, which is the version.

The 1 pre-assembled part on `05L ENC` is the encoder itself, EC12E2420301. If it arrives unfitted, install it as described in Phase 2. On `03L·R USB`, the shell tabs of the USB-C connector may arrive unsoldered.

![Backs of the seven board types. 01L MAIN and 02R MAIN are at the top with enlarged markings between them. Below are 03L·R USB, 04L CORNER, 05L ENC, 06R OPT and 07L·R LUG, each with its quantity.](./images/fig-05-pcb-overview-7boards.webp)

Figure 3. The backs of the 7 types and 9 boards for a keyboard. The number and name in white tell you the type and the hand. `03L·R USB` and `07L·R LUG` fit either hand, and you use 2 of each. The boards are shown at different scales so that you can read the markings.

### Parts to solder by hand

There are 44 parts to solder by hand on each keyboard. On the main boards, the front (F side) is where the switches plug in, and the back (B side) faces the lower base.

| Part | Part number | Per keyboard | Location | Side the part sits on |
| --- | --- | ---: | --- | --- |
| Choc socket | CPG135001S30 | 39 | 18 on `01L MAIN`, 18 on `02R MAIN`, 3 on `04L CORNER` | Back |
| Status light LED (D23) | XL-1608WWC-06 | 2 | 1 each on `01L MAIN` and `02R MAIN` | Front |
| Fuse (F1, 0.75 A) | 0466.750NRHF | 2 | 1 on each of the 2 `07L·R LUG` boards | Front |
| Optical sensor (U1) | PMW3610DM-SUDU | 1 | `06R OPT` | Front |

You also solder 6 battery wires, 3 encoder wires and 6 optical wires.

### Screws and inserts

All screws are M2 hex socket cap screws from the WILCO UC-02 series. There are 3 lengths and 40 screws per keyboard. All 3 lengths have a 3.8 mm head diameter, a 2 mm head height and a 1.5 mm hex socket. No washers are used.

| Screw | WILCO part number | Left | Right | Total |
| --- | --- | ---: | ---: | ---: |
| M2×5 | UC-0205 | 14 | 12 | 26 |
| M2×6 | UC-0206 | 7 | 5 | 12 |
| M2×12 | UC-0212 | 2 | 0 | 2 |
| Total | | 23 | 17 | 40 |

M2×5 and M2×6 differ by only 1 mm in length, measured from under the head. Sort them with calipers before you start, and write the length on each bag.

![Three screws at the same scale above ten views that show the holes, quantity and mating part for each joint. Badges in three colors separate M2×5, M2×6 and M2×12.](./images/fig-03a-screw-map.webp)

Figure 4. Where the 40 screws go. The badges are dark gray for M2×5, yellow for M2×6 and red for M2×12. The insert nuts are already installed.

There are 10 joints. The next table lists them in the order you work.

| Joint | Screw | Left | Right | Threads into | Phase and section |
| --- | --- | ---: | ---: | --- | --- |
| Left encoder board `05L ENC` ears | M2×5 | 2 | 0 | Installed inserts in the left encoder retainer | Phase 2, "Left encoder board" |
| Main boards `01L MAIN` and `02R MAIN` to plate | M2×5 | 4 | 4 | Installed inserts in the plate | Phase 4, "Main boards and plates" |
| Left corner board `04L CORNER` retainers | M2×5 | 2 | 0 | Installed inserts in the left control module | Phase 4, "Left encoder and control module" |
| Left encoder retainer | M2×12 | 2 | 0 | Installed inserts in the left control module | Phase 4, "Left encoder and control module" |
| Left window-frame clamps | M2×6 | 2 | 0 | Installed inserts in the upper shell | Phase 4, "Left window-frame clamps and octagonal frame" |
| Plate to upper shell | M2×6 | 2 | 2 | Installed inserts in the plate | Phase 4, "Fitting the plates" |
| Rear USB board `03L·R USB` | M2×5 | 2 | 2 | Installed inserts in the lower base | Phase 4, "Rear USB boards and right optical board" |
| Right optical board `06R OPT` | M2×5 | 0 | 2 | Installed inserts in the lower base | Phase 4, "Rear USB boards and right optical board" |
| Battery cradle | M2×5 | 4 | 4 | Plastic pilot holes in the lower base (no inserts) | Phase 4, "Battery bay and battery wires" |
| Lower base to upper shell | M2×6 | 3 | 3 | Installed inserts in the upper shell | Phase 4, "Base screws" |

Screws are easy to mix up in 4 places.

- All 3 lengths come together around the left control module. The long M2×12 is used only for the left encoder retainer, which takes 2 screws. The `05L ENC` ears and the `04L CORNER` retainers take 2 M2×5 screws each, and the window-frame clamps take 2 M2×6 screws.
- The inserts in the plates take 2 lengths. The main boards are held by M2×5, 4 per hand, and the plates are fixed to the upper shells by M2×6, 2 per hand.
- The battery cradles are held by M2×5, 4 per hand, driven straight into plastic pilot holes in the lower bases. Never use M2×6 here, because its tip comes close to the bottom of the hole.
- The base is closed with M2×6, 3 per hand.

The inserts are the heat-set type, with an outer diameter of 3.2–3.5 mm and a length of 4 mm. All 32 are assumed to be in the case parts already. The table under "Checking the installed inserts" in Phase 1 gives the number in each part.

### Other parts

| Part | Per keyboard | Specification |
| --- | ---: | --- |
| Switches | 39 | Kailh Choc V2 |
| Trackball | 1 | 55 mm diameter |
| Support balls | 3 | Ceramic balls, 3.000 mm diameter, G5 or G10 |
| Lens | 1 | LM18-LSI |
| Positive contacts | 2 | Takachi IT-3SP |
| Negative contacts | 2 | Takachi IT-3SM |
| AA cells | 2 | Alkaline or NiMH |
| Weights | 55 | 19 × 11.6 × 3.8 mm, 5 g each |
| Rubber feet | 12 | 3M SJ-5302, 7.9 mm diameter |
| JST SH harnesses | 5 | 2 with 4 pins, 2 with 7 pins, 1 with 8 pins |

For the 6 wires to the right optical board `06R OPT`, use 1 set with a 6-pin plug on one end only. Choose JST SH wire with an insulation diameter of 0.40–0.45 mm. The battery wire is 1.20 mm in diameter on the contact side and 1.70 mm on the main board side. The main board side is designed for silicone-insulated, finely stranded wire (AWG 24 is a candidate) that can bend to a 2.50 mm radius. No specific wire has been chosen yet, so check both the specifications and the actual wire.

You also need 0.20 mm insulating double-sided tape, heat-shrink tubing, polyimide tape and neutral-cure silicone adhesive made for electronics. Do not use silicone that gives off acetic acid. Do not use cyanoacrylate glue near the lens.

## Tools

Tools for Phase 1:

- Hex driver, 1.5 mm across flats, 3.5 mm shaft diameter (fits all 3 screw lengths)
- Calipers
- Flush cutters, fine tweezers and a tray with a rim
- Safety glasses

Tools added from Phase 2 to Phase 4:

- Temperature-controlled soldering iron
- Fine soldering tip, and a tip with high thermal mass for the USB-C connector tabs
- Solder, flux (no-clean type for the optical sensor), cleaner and a magnifier
- Multimeter with a diode mode and an mA range
- 1 kΩ resistor (1/4 W) and a 100 Ω resistor for discharging
- 1 AA cell holder that is not attached to any board
- Current-limited bench supply that can deliver 5 V, 7.0 V and 1.50 V
- SWD probe that can read and write memory while the CPU keeps running
- Oscilloscope (for the protection test in the right hand)
- Spring scale for checking the pull on wires
- Crimping tool that fits JST SH terminals (if you make the harnesses yourself)

A multimeter and a 1 kΩ resistor take you only as far as "Battery-side polarity and shorts" in Phase 3. Checking voltages and flashing need a current-limited supply. Using the trackball in the right hand also requires the protection test with an oscilloscope.

## Phase 1: Work before the boards arrive

This guide assumes that the M2 insert nuts are already pressed into 5 types of case part: the upper shells, plates, lower bases, left control module and left encoder retainer, 32 places in total. You do not need a soldering iron in this phase.

The screws used here are 6 M2×6 for the test fit and 4 M2×5 for the battery bay trial. Take them out after checking, and use them again in Phase 4.

### Part version and finish

1. Check the case version. If the inside of the right cup has 3 pockets with clips for the support balls, it is A-5.12.0. Do not combine a cup that lacks the pockets with the new bezel.
2. If the supports and brim are still on, cut the brim with flush cutters outside both ends of the rear support. Peel off the brim everywhere except the rear first.
3. On the left upper shell, pull the posts beside the vertical rib straight down first, then the lattice posts under the roof. On the right upper shell, the thick trunk below the window will not come out in one piece. Reach in from the bottom with flush cutters, cut the branch tips into small pieces and remove them.
4. Cut away the brim left at the rear, then remove the rear support while holding the case. Do not pry against the top edge of the window. Keep blades off the 45° slope behind the right window as well.
5. Look for chips and sagging on the roof and window frame. Remove burrs from the screw holes, tongues and clip roots before fitting any parts together.

### Checking the installed inserts

Check the number of nuts and the threads in each part. In the next table, the text in parentheses is the screw that goes into those holes in Phase 2 and Phase 4.

| Part with inserts | Left | Right | Used for, and screw |
| --- | ---: | ---: | --- |
| Upper shell | 5 | 3 | 3 for each base (M2×6). 2 more on the left for the window-frame clamps (M2×6) |
| Plate | 6 | 6 | 4 for each main board (M2×5), 2 for fixing each plate to the upper shell (M2×6) |
| Lower base | 2 | 4 | 2 for each rear USB board (M2×5). 2 more on the right for the optical board (M2×5) |
| Left control module | 4 | 0 | 2 for the corner board retainers (M2×5), 2 for the encoder retainer (M2×12) |
| Left encoder retainer | 2 | 0 | 2 for the encoder board ears (M2×5) |
| Total | 19 | 13 | 32 per keyboard |

1. Count the inserts in each part against the table.
2. Check that the end of each nut is level with the seat and that the nut is straight. A nut that stands above the seat lifts the board or retainer that sits on it.
3. Turn an M2×5 screw in by hand, only a few turns, and check that it does not catch and that the nut does not turn with it. The pilot holes are 4.85 mm or 5.85 mm deep. With no part under the screw head, an M2×5 screw driven all the way in hits the bottom of some holes.
4. The 2 nuts for the optical board in the right lower base are in horizontal holes. Turn the lower base on its side so that you do not miss them.
5. If a nut is missing, tilted, loose or standing above the seat, fix it before you go on.

Test piece 07a is for choosing a pilot hole size when you press the nuts in yourself. This guide does not use it.

### Support balls

The support balls are not glued. Work over a tray with a rim so you can find any ball that rolls away.

1. Remove the cup's brim and take off the bezel. Set the cup with the octagonal opening down and the face that goes inside the upper shell up.
2. Check the center and side clips for stringing and cracks.
3. From inside the recess for the large ball, place a support ball between the left and right clips. Push it horizontally along the floor, from the center of the cup outward. Pushing from above drives it against the stop face, and it will not go in.
4. Stop when the ball touches the left and right stop faces at the back. If it catches partway, or a clip discolors or cracks, stop working.
5. From the side, check that all 3 balls sit on the floor and are held by the clips on both sides.
6. Turn the cup over gently above the tray. If any ball falls out or rattles, do not use that cup.

![Black right cup with three white support balls in their clips. A section of the center clip has an arrow pointing from the cup center outward, and an enlarged view shows a ball held on both sides.](./images/fig-03b-ceramic-bearings.webp)

Figure 5. The positions of the 3 support balls and the direction they go in. Push each ball horizontally along the floor of its pocket, from the center of the cup outward. A ball is in place when the clips hold it on both sides, as shown at the bottom right.

### Right octagonal bezel and ball

Before the cup goes into the case, check the lock and the ball's rotation on the bench. All turning directions are as seen facing the front of the ball.

1. Fit only the bezel, without the ball. With the short side of the bezel up, turn it 18° clockwise from the position parallel to the window and insert its 3 rear clips into the slot openings. The openings are unevenly spaced, so if the bezel does not go in, check its orientation.
2. Turn it 18° counterclockwise. It is locked if it stops where the octagon's sides line up with the cup and does not rattle when pushed or pulled.
3. To remove it, turn it 18° clockwise without pushing, then pull it toward you.
4. Place the 55 mm ball in the cup with its 3 support balls, and lock the bezel.
5. Measure how far the ball rises above the face of the bezel. With a ball of 55.00 mm, expect about 13.40 mm. If the value is far off, check that all 3 support balls are fully seated.
6. Press down lightly with a finger and roll the ball in 24 directions, 15° apart. Check that the rolling force is the same before and after locking, and that nothing catches.
7. Remove the bezel and ball. Check that no support ball has lifted or moved and that the edge of the bezel has no rub marks from the ball.

### Test-fitting the upper shells and lower bases

Screws: M2×6 (UC-0206), 3 per hand, 6 in total.

1. Align the outer rib of the left lower base with the bottom opening of the left upper shell. Check that the seam has no gap and that the edge of the lower base sits about 0.15 mm inside the upper shell.
2. Lightly tighten 3 M2×6 screws from the bottom. Check that the seams at the bottom and rear line up.
3. On the right, put the cup in first, with its bezel and ball removed. Turn the support ball side down and bring the cup in at an angle from the bottom of the upper shell. Move the last 8 mm straight toward the window, and hold the cup where its flange meets the slope behind the window.
4. Align the posts of the right lower base behind the cup, close it and lightly tighten 3 M2×6 screws.
5. Fit the bezel through the right window and check that the octagon's sides line up with the window when locked. Repeat the check with the ball in place.
6. After checking, remove the right bezel and ball first, then take out the base screws while holding the cup. Store both hands disassembled.

### Left octagonal frame

The left octagonal frame is held by 4 rear clips, and it has no twist release. Once it locks onto the control module, removing it means opening each clip by about 0.56 mm from inside the upper shell.

1. With test piece 07j, attach and remove the clips and catches about 10 times. Check that the clip roots do not discolor or crack and that the holding force does not drop.
2. Hold the final frame against the upper shell window, with the small dial window up, and check only that the outline matches. Do not push it all the way in.

If you have the 08a mock-ups, you can assemble as far as the left control module and check how far the dial sticks out. The mock-ups occupy the same space as the real parts, so remove them all before the final build.

### Battery bay trial assembly

Screws: M2×5 (UC-0205), 4 in total. They go into plastic holes, not inserts, so do not use M2×6, which is 1 mm longer. Its tip comes close to the bottom of the hole.

Test piece 07h contains a stand cut from the battery bay of the left lower base, plus the left lid, cradle and leaf spring. Check how they move without the wiring, battery lug board `07L·R LUG` or weights.

1. Use the IT-3SP and IT-3SM unmodified. Do not bend their raised tabs.
2. Face both contacts toward each other, point the solder tongues to the left, and lower them straight down into the slots of the stand. The IT-3SM, which has the spring, is the negative contact.
3. Set the leaf spring on its seat with the hump toward the cell and the bent ends up. The support plates at both ends carry it.
4. Turn the taller end of the cradle to the negative side and lower the cradle straight down, guiding both ends of the leaf spring into the slots.
5. From the inside, tighten 4 M2×5 UC-0205 screws a little at a time in a diagonal pattern. Keep the driver vertical, and stop when the cradle is seated and the contacts and leaf spring no longer move. If a plastic hole strips, stop there.
6. Press the round dimple in the lid. The opposite edge lifts and the lid comes off.
7. Use an AA mock-up, or a real AA cell in a stand with no wiring at all. Insert the negative end first at an angle, push against the spring and lower the positive end.
8. Press near the negative end and check that the positive end lifts so you can take the cell out.
9. Hook the 2 clips on the dimple side of the lid at an angle, then press the opposite edge closed. Check that the lid is level with the bottom.

![Cutaway of the left lower base. From the top: four M2×5 screws, cradle, both contacts, base and lid. Details show the contacts and leaf spring, the back of 07L·R LUG and the dimple in the lid.](./images/fig-04-battery-door-assembly.webp)

Figure 6. The left battery bay. The hump of the leaf spring faces the cell, and the taller end of the cradle goes on the negative side. The cradle is held from the inside by 4 M2×5 screws. The wires and `07L·R LUG` in the top right view go in during Phase 4, so leave them out of this trial. The red circle at the bottom right marks the dimple you press to open the lid.

Do not solder wires to the contacts until the battery lug boards `07L·R LUG` arrive and you have settled the wire lengths. Heating a contact after it is in the lower base deforms the plastic slot. Finish the soldering and insulation on the bench before the contacts go into their slots. Do not close up the final lower base until then.

### Parts to measure now

The following parts affect the dimensions of the boards and case. Measure and record them before the boards are made, or before they arrive.

- EC12E2420301: width, thickness and projection of the mounting tabs, plus shaft diameter, hollow section and D-flat position
- IT-3SP and IT-3SM: width, thickness, projection, tongue direction and polarity

Once you have measured the EC12E2420301 shaft, choose the dial fit with test piece 07c. Do not force it, and do not use a hole whose estimated press force is 40 N or more.

### Storage until the boards arrive

Stop here. If you have checked the threads of the 32 inserts, the 3 support balls are in, and the test fits and the battery bay trial are done, you have finished everything possible before the boards arrive. Keep the left and right parts apart, and put the screws back in their M2×5, M2×6 and M2×12 bags. Store the cup with its support balls so that nothing presses on the clips.

## Phase 2: Inspecting and soldering the boards

Work with every cell, USB cable and SWD probe disconnected. Nothing is powered at any point in this phase.

### Inspection

1. Sort the boards by their markings. You should have 1 each of `01L MAIN`, `02R MAIN`, `04L CORNER`, `05L ENC` and `06R OPT`, and 2 each of `03L·R USB` and `07L·R LUG`, which fit either hand. That makes 9 boards of 7 types.
2. Check that you can read the name and `REV.0` on the back of every board, and that no white print covers a pad.
3. Check that the free corners at the front and rear of `01L MAIN` and `02R MAIN` are cut at 45°. A board with square corners will not fit the upper shell.
4. Count the upward-facing connectors: 3 on `01L MAIN`, 3 on `02R MAIN` and 1 on `04L CORNER`. That makes 7 in total.
5. With a magnifier, look for damaged parts, solder bridges and tilted parts. Check each main board, 1 at a time, for missing small parts on the back.
6. Before soldering, measure the points listed under "Resistance checks before power-up" below and write the values down. If a value changes later, you can suspect the soldering done in between.

### Where to solder

![Yellow marks 39 sockets on the backs of 01L MAIN, 02R MAIN and 04L CORNER. The center details show D23 on the front, and the lower row shows the optical sensor and fuse. Wire pads are red.](./images/fig-06-pcb-handsolder-map.webp)

Figure 7. Where to solder by hand. Yellow marks the 44 parts you solder and red marks the pads for wires. Red does not indicate polarity. B is the back and F is the front. Compare the markings on the board with the figure and check the side before you start. The encoder and white connectors are pre-assembled.

Different parts need different temperatures. If the instructions for your solder give a temperature, follow those first.

| Location | Tip temperature | Conditions |
| --- | --- | --- |
| Sockets and wires | 320–350 °C | Heat both the pad and the terminal. Allow about 3 seconds for 1 joint |
| D23 | 300 °C or less | Iron under 30 W, 1 time per terminal, within 3 seconds |
| EC12E2420301 | 350 °C | 1 time per terminal, 3 seconds. Leave the shaft in a detent |
| USB-C connector shell tabs | 350–380 °C | Use a tip with high thermal mass |
| Optical sensor | Cover the body and work quickly | Use no-clean flux and do not wash |

### Main board sockets

On both `01L MAIN` and `02R MAIN`, the sockets go on the back and the LED goes on the front. If you fit the LED first, it presses against the bench while you work on the back. Fit all 18 sockets before moving on to the LED.

1. Lay the board with its back facing up and align the 2 barrels of the socket with the holes. The hole positions set the orientation.
2. Tack one terminal and check from the side that the socket sits flat on the board. If it has lifted, melt the solder and press it down again.
3. Solder the other terminal, then add solder to the first terminal.
4. After all 18 are done, use a magnifier to look for bridges to nearby pads and parts.

The following 12 sockets are turned 180°. Match this orientation when you insert the switches. Some thumb and corner keys are also angled or sideways.

| Board | Turned 180° | Angled or sideways |
| --- | --- | --- |
| Left main board `01L MAIN` | SK4 (V), SK5 (B), SK10 (G), SK14 (R), SK15 (T) | SK16 (Shift) 354.5°, SK17 (Space) 349° |
| Right main board `02R MAIN` | SK1 (/), SK4 (M), SK8 (K), SK12 (O), SK13 (I), SK18 (Option) | SK16 (Nav) 5.5°, SK17 (Enter) 11° |
| Left corner board `04L CORNER` | SK3 (voice input) | SK1 (left click) 270°, SK2 (right click) 270° |

### Status light LED

D23 is a warm white LED under Space on the left and Enter on the right. It cannot be fitted after the switches are in.

1. Turn the front of the board up. Use the LEDs within 168 hours of opening the moisture-proof bag. If more time has passed, dry them at 60 °C for 24 hours.
2. Point the green mark on the LED (the cathode) toward the line printed on the board.
3. With an iron under 30 W set to 300 °C or less, solder each terminal 1 time, within 3 seconds.
4. Set the multimeter to diode mode, with the red probe on pin 2 and the black probe on pin 1. Then swap the probes and check that the reading depends on direction. A resistor is wired in parallel, so if the result is unclear, lift one side and measure again. Do not apply power until you are sure of the orientation.
5. Try 1 switch in place and check that it does not touch the LED even when fully seated. Remove it after checking.

### Left corner board

1. Fit 3 sockets on the back of `04L CORNER`, the side marked `B`. SK1 is the upper click key, SK2 is the lower click key and SK3 is voice input.
2. Remove burrs from the outline and notches. These catch when the board goes into the module.

### Left encoder board

This section uses the `05L ENC` board and 2 M2×5 (UC-0205) screws. Do not use M2×6 or M2×12 for the 2 ears. The M2×12 screws fix this retainer to the control module in Phase 4.

If the encoder is already fitted, check the solder on its legs and that the body sits flat, then go to step 4.

1. Place the EC12E2420301 on the front of `05L ENC`, the side marked `F`, and check that its mounting tabs and 3 terminals fit the holes without force. If they do not fit, do not file or bend the legs. Check the board version.
2. Turn the shaft so that it rests in a detent.
3. Hold the body flat against the board and solder the terminals and mounting tabs on the back.
4. Check that the 2 installed inserts in the encoder retainer do not stand above the seat.
5. Point the encoder shaft up and keep `05L ENC` level. Lower it 25 mm straight along the shaft from above the retainer, and tighten the left and right ears alternately with 2 M2×5 screws.
6. Connect J2 on `04L CORNER` to J1 on `05L ENC` with 3 wires of 0.56 mm outer diameter. Solder both ends on the back. From pin 1, the order is A, B, GND, and the back is marked `1A`, `B` and `G`.
7. Cut the wires to 41, 43 and 45 mm first, lay them along the actual groove, then trim the excess. Route all 3 around the outside of the encoder's A terminal.
8. Fix the insulation at both ends with neutral-cure silicone, following the FIX marks.

If you attach the wires first, `05L ENC` cannot be lowered straight onto the retainer. Always tighten the ear screws before attaching the wires. Do not press the dial on until the bench test is finished. Figure 8 shows where the ear screws go.

### Rear USB boards

The 2 `03L·R USB` boards are identical, and each fits either hand.

1. Check that the 4 shell tabs of the USB-C connector are soldered. If they are not, solder them from the back.
2. Measure the height of the solder and tabs on the back. If it is more than 0.60 mm, reduce it.
3. Check that the 4 tabs have continuity to GND and that the connector does not rattle when moved back and forth.

### Right optical board

Hand-soldering the optical sensor is not among the mounting methods approved by the manufacturer. This applies to the right optical board `06R OPT`. Its laser safety rating (Class 1) depends on the board circuit, the factory output setting, the LM18-LSI lens and proper fixing of the lens all being in place.

1. Cover the opening and body of the PMW3610DM-SUDU with polyimide tape.
2. On the front of `06R OPT`, the side marked `F`, align pin 1 of the sensor with the square pad at the top right.
3. Quickly solder the 16 terminals that come through to the back, using no-clean flux. Do not wash the board.
4. Insert the 6 optical wires into J1 from the back and solder them on the front. From pin 1, the back is marked `1V9`, `2G`, `3CK`, `4IO`, `5CS` and `6M`. Keep the wire ends and solder on the front to 0.30 mm or less on all 6.
5. Fix the insulation with neutral-cure silicone.
6. Check that no neighboring J1 terminals are shorted. The copper gap between pin 1 and pin 2 is only 0.17 mm.
7. Measure the resistance between pin 15 of the sensor and GND. Expect 1 MΩ or more, and do not apply power if it is near 75 kΩ. Do not use an insulation tester that applies high voltage.
8. Remove the protective tape and check with a magnifier that the opening is clean. Also check that the lens is marked LM18-LSI.

### Battery lug boards and contacts

Solder the battery wires on the bench, before the contacts go into the slots in the lower base. Never connect a real cell to a battery lug board `07L·R LUG` that is not yet fixed in the case.

`07L·R LUG` fits either hand, and you assemble the 2 boards in the same way. Solder on the front, the side without the board name. With `LUG+` the right way up, the large pad on the left is J1, the upright part in the middle is F1 and the small pad at the top right is J2. `WIRE+` at the right edge refers to J2. If you attach the wire to the lower terminal of F1, just left of that text, the current bypasses the fuse.

1. Solder the fuse to the pads at both ends of F1. Check the fillets at both ends with a magnifier, wash off the flux and let the board dry.
2. Measure the resistance between J1 and J2. The nominal value at 25 °C is 0.106 Ω, with an upper limit of 0.159 Ω. Reading this value takes a meter with 4-wire measurement. An ordinary multimeter can only confirm continuity.
3. Connect the tongue of the positive contact to J1 (`LUG+`) on `07L·R LUG` with 1.20 mm wire.
4. Attach the 1.70 mm wire that runs to the main board to J2 (`WIRE+`) on `07L·R LUG`.
5. Attach the 1.70 mm wire that runs to the main board to the tongue of the negative contact.
6. Check with a magnifier that no solder or wire strand from J1 reaches the far side of F1.
7. Cover the solder joints on both contacts with heat-shrink tubing that overlaps the wire insulation. Do not wrap `07L·R LUG` in tubing.
8. Pull each wire along its axis with 5 N for 10 seconds. It passes if no pad lifts and the continuity does not change.

| Battery wire | Connects | Left | Right | Insulation diameter |
| --- | --- | ---: | ---: | ---: |
| Positive contact wire | Positive contact to `07L·R LUG` J1 | 7.99 mm | 8.99 mm | 1.20 mm |
| Positive wire | `07L·R LUG` J2 to main board J1 pin 1 | 84.67 mm | 83.20 mm | 1.70 mm |
| Negative wire | Negative contact to main board J1 pin 2 | 107.80 mm | 107.80 mm | 1.70 mm |

The table gives the path length with the case closed. It does not include any allowance for soldering or installation. Before cutting, add what your actual parts need.

### Harnesses

| Harness | Main board end | Other end | Pins | Length |
| --- | --- | --- | ---: | ---: |
| Left power switch | `01L MAIN` J2 | Left `03L·R USB` J3 | 4 | 115 mm |
| Left USB | `01L MAIN` J3 | Left `03L·R USB` J2 | 7 | 94 mm |
| Left corner | `01L MAIN` J4 | `04L CORNER` J1 | 8 | 45 mm |
| Right power switch | `02R MAIN` J2 | Right `03L·R USB` J3 | 4 | 115 mm |
| Right USB | `02R MAIN` J3 | Right `03L·R USB` J2 | 7 | 98 mm |
| Right optical | `02R MAIN` J5 | `06R OPT` J1 (soldered) | 6 | 86 mm |

Lengths run from housing exit to housing exit with the harness connected. They do not include the wire used for crimping. `01L MAIN` has no J5, and `02R MAIN` has no J4.

Every harness connects matching pin numbers at its two ends. The signals are as follows.

| Harness | Pin 1 | Pin 2 | Pin 3 | Pin 4 | Pin 5 | Pin 6 | Pin 7 | Pin 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Power switch (4 pins) | EN_SW | KICK | GND | KCHG | | | | |
| USB (7 pins) | Empty | GND | D− | D+ | GND | VBUS | GND | |
| Left corner (8 pins) | GND | R3 | C0 | C1 | C2 | ENC_A | ENC_B | GND |
| Optical (6 wires) | 1.9 V | GND | SCLK | SDIO | NCS | MOTION | | |
| Encoder (3 wires) | A | B | GND | | | | | |

The main boards and `04L CORNER` take housings with a protrusion (SHR-04V-S-B, SHR-06V-S-B, SHR-07V-S-B, SHR-08V-S-B). `03L·R USB` takes housings without one (SHR-04V-S, SHR-07V-S). If you mix them up, the plug will not fit in the rear of the case. The crimp terminal is SSH-003T-P0.2-H. Leave pin 1 of the USB harness empty.

Pre-crimped harnesses with 4, 7 and 8 pins have not yet been found at shops in Japan. If you cannot find them, buy the housings and crimp terminals listed above and crimp the wires yourself.

For each harness, check continuity between matching pins and isolation between different pins. Label the harnesses so you do not swap left and right.

### Resistance checks before power-up

Discharge the boards, then measure the resistance to GND with a multimeter that uses a low test voltage. Note whether the reading moves as parts charge or stays low. If you find a low resistance you cannot explain, do not apply power.

| Board | Test points | GND |
| --- | --- | --- |
| Rear USB board `03L·R USB` | TP1 (VBUS_P) | TP2 (GND) |
| Both main boards `01L MAIN`, `02R MAIN` | TP1 (B+), TP2 (V2), TP4 (USB) | TP3 (G) |
| Both main boards `01L MAIN`, `02R MAIN` | TP5 (V1), TP6 (VN), TP7 (SYS) | TP3 (G) |
| Right main board `02R MAIN` | TP12 (1V9) | TP3 (G) |

The test points are on the back of every board. The text in parentheses is what is printed on the board. On `02R MAIN`, TP9 (CK) and TP10 (RST) sit close together, so compare the part number and position with Figure 7.

## Phase 3: First power-up and flashing

Before anything goes into the case, check each hand separately on the bench. Use a real cell only in "Battery-side polarity and shorts", and keep the harnesses, right optical board `06R OPT` and battery lug boards `07L·R LUG` disconnected until the step that calls for them.

### Test leads

Solder the following leads before connecting any cell or supply. Make them long enough to change connections away from the board, and insulate the leads 1 at a time so that their ends cannot touch.

1. Attach 1 test lead each to pin 1 and pin 2 of J1 on the main board. Pin 1 is positive and pin 2 is negative. The back of the board is marked `BAT+` and `BAT-`.
2. Attach test leads to TP1 (B+), TP2 (V2), TP3 (G), TP5 (V1), TP6 (VN) and TP7 (SYS).
3. For flashing, also attach leads to TP7 (SYS), TP8 (IO), TP9 (CK) and TP11 (G). The TP7 lead can serve both purposes.
4. On `02R MAIN`, also attach leads to TP12 (1V9) and pin 1 of R33. Pin 1 of R33 is the signal that switches the optical supply on and off.
5. Check with a multimeter that no leads are shorted to each other.

### Power switch direction

The outside of the case has no on or off marks. On both hands, the switch is on when the slider is on the side away from the USB-C connector. From the user's point of view, on is to the right for both the left and right hands.

The back of `03L·R USB` is marked `ON <-> OFF` and `USB-C`, with `ON` on the side farther from `USB-C`. You cannot see the back once the board is in the case, so check the direction now.

With `03L·R USB` on its own, measure between pin 1 of J3 and TP2 (GND).

| Slider position | Resistance |
| --- | --- |
| Off | About 1 kΩ |
| On | Open |

Check that both positions match the table, then leave the switch off.

### Testing the rear USB boards alone

Disconnect the main board, harnesses, cells and computer, and test only `03L·R USB`. This needs a current-limited bench supply.

1. Connect a 1 kΩ discharge resistor between TP1 (VBUS_P) and TP2 (GND).
2. Set the supply to 5 V and 100 mA and apply it to VBUS and GND of the USB-C connector. Check that a voltage appears at TP1.
3. Slowly raise the input to 7.0 V and note the voltage at which the output at TP1 drops. Measure the input voltage at the same time, so that you do not mistake a drop caused by the current limit for the protection working.
4. If the output does not drop by 7.0 V, do not use the board.
5. Return the input to 0 V, let the board discharge, and check that the output comes back at 5 V.
6. Test the 2 boards in the same way.

Never apply 7.0 V with a main board or computer connected.

### Battery-side polarity and shorts

Before soldering the battery wires, check that the battery side of the main board has no short and that the reverse-polarity protection works. The 1 kΩ resistor limits the current to about 1.5 mA.

Prepare everything without a cell in the holder.

1. Connect J2 on the main board to J3 on `03L·R USB` with the 4-pin harness, and turn the power switch off. Do not connect any other harness or the SWD probe.
2. Check that the voltage between TP1 (B+) and TP3 (G) is below 0.3 V.
3. Connect the positive side of the cell holder, the 1 kΩ resistor, the multimeter on its mA range and the lead from pin 1 of J1 in series, in that order.
4. Connect the lead from pin 2 of J1 to the negative side of the cell holder.

If you use a bench supply, connect it in place of the cell holder at 1.50 V and 10 mA. You may leave out the 1 kΩ resistor.

| Test | Connection | Current after 5 seconds | TP1 relative to TP3 |
| --- | --- | --- | --- |
| Correct polarity | Positive to J1 pin 1, negative to J1 pin 2 | Below 0.1 mA | About the same as the cell voltage |
| Reverse polarity | Positive to J1 pin 2, negative to J1 pin 1 | Below 0.1 mA | −0.1 to 0.1 V |

1. Put the AA cell in the holder with the correct polarity and read the current. If about 1 mA keeps flowing, suspect a short and remove the cell at once.
2. Measure the voltage at the far ends of the TP1 and TP3 leads. If you have only 1 multimeter, read the current, remove the cell, replace the meter with a direct connection and then measure.
3. Remove the cell and wait until the voltage between TP1 and TP3 falls below 0.3 V. If it does not, apply a 100 Ω resistor at the ends of the leads for 1 second.
4. Swap positive and negative at the far ends of the J1 leads and run the reverse-polarity test.
5. Remove the cell when you are done.

This test checks the board with the switch off. Current through 1 kΩ is too low to start the board, even with the switch on. If you do not have a bench supply, stop here.

### Voltage checks at 5 V

Before you start, make sure no real cell is connected. Do not use a computer's USB port or a USB charger.

1. Connect J3 on the main board to J2 on `03L·R USB` with the 7-pin harness. Leave `06R OPT` and `04L CORNER` disconnected.
2. Set the supply to 5 V and 100 mA and apply it to the rear USB-C connector.
3. With TP3 (G) as the reference, measure the points marked "5 V applied" in the next table.
4. Switch the supply off and measure the other hand in the same way.

| Test point | Condition | Pass range |
| --- | --- | --- |
| TP4 (USB) | 5 V applied | 4.73 V or more |
| TP5 (V1) | 5 V applied | 3.217–3.333 V |
| TP7 (SYS) | 5 V applied | 3.211–3.333 V |
| TP2 (V2) | 1.50 V applied to the battery side | 2.824–3.113 V |
| TP7 (SYS) | 1.50 V applied to the battery side | 2.818–3.113 V |
| TP12 (1V9, right only) | Optical supply on | 1.842–1.958 V, always below 2.2 V |

### Flashing the test firmware

Omnis has no bootloader, so you cannot flash it by copying a file over USB. Each main board gets its own file, written over SWD. Read the marking on the board, and choose the left file for `01L MAIN` and the right file for `02R MAIN`.

| Board | Test firmware | Normal firmware |
| --- | --- | --- |
| Left main board `01L MAIN` | omnis-bringup-left | omnis-left |
| Right main board `02R MAIN` | omnis-bringup-right | omnis-right |

To build the firmware, install Rust 1.100.1, the standard library for `thumbv7em-none-eabihf`, Arm GNU Toolchain 14.3.Rel1 and libclang.

```sh
git clone https://github.com/e-sp9/omnis-keyboard.git
cd omnis-keyboard/firmware
export CARGO_TARGET_DIR="$(mktemp -d)"
cargo build --locked -p omnis-device --release --target thumbv7em-none-eabihf --bins
out="$CARGO_TARGET_DIR/thumbv7em-none-eabihf/release"
arm-none-eabi-nm "$out"/omnis-bringup-left | grep OMNIS_BENCH
arm-none-eabi-nm "$out"/omnis-bringup-right | grep OMNIS_BENCH
```

| SWD signal | Main board |
| --- | --- |
| Voltage reference | TP7 (SYS) |
| SWDIO | TP8 (IO) |
| SWDCLK | TP9 (CK) |
| GND | TP11 (G) |

1. With the power off, connect the 4 SWD wires. Do not power the board from the probe.
2. Apply 5 V at 100 mA to the rear USB-C connector of a single hand.
3. Read out and save the current Flash and UICR.
4. In your flashing tool, select nRF52840 and choose the test file for the side marked on the board. Erase only the pages the application uses, write, verify and then reset. A full erase also removes the calibration values, fault record and settings.
5. Read back `PSELRESET[0]` and `PSELRESET[1]` in UICR and check that both are set to P0.18.

Detailed specifications are in the [firmware README](https://github.com/e-sp9/omnis-keyboard/blob/main/firmware/README.md). Use the README from the same version as the files you flash.

### Voltage calibration

The test firmware does not communicate over USB. Read and write 24 words of 32 bits over SWD, starting at the address of `OMNIS_BENCH` that you found with `arm-none-eabi-nm`. Word numbers start at 0. Do not halt the CPU at a breakpoint while the board is powered.

1. With TP3 as the reference, measure the voltages at TP7 and TP6 with a multimeter. Read words 12 and 13 at the same time.
2. As whole numbers in mV, write the measured TP7 value to word 16, the measured TP6 value to word 17, the value of word 12 to word 20 and the value of word 13 to word 21.
3. Write `0x43414C31` to word 0. If word 9 becomes 3 and words 2 and 3 match the measured values, the temporary calibration has worked. It is lost on reset.

For the left hand, skip the next section, "Protection test for the right hand", and go on to "Battery-side power and saving the calibration".

### Protection test for the right hand

This test checks that the optical supply shuts off, and it needs an oscilloscope. Leave `06R OPT` disconnected. If you do not have an oscilloscope, do not go on to this test or the right-hand calibration. An uncalibrated right hand can use its keys and wireless link, but the trackball will not work.

1. Watch TP12 (1V9) and pin 1 of R33 at the same time. Before sending any command, check that pin 1 of R33 is Low and word 5 is below 100 mV.
2. On a board that has never been used, the fault record is empty, so word 1 is 2. Write `0x53455256` to word 0 1 time and wait until word 1 becomes 1. If word 1 is 2 on a board that has been used, find out whether a fault was recorded, and do not clear it while the cause is unknown.
3. Write `0x54455354` to word 0 1 time. If word 9 becomes 1, word 1 becomes 2 and word 8 holds a discharge time, the automatic shutoff has worked.
4. On the waveform, check that TP12 is 1.842–1.958 V when on, that it always stays below 2.2 V including while rising, and that it discharges after switching off.
5. Reset the board and check that word 1 is still 2. If pin 1 of R33 stays Low after you write `0x54455354` to word 0 again, the protection against re-powering works.
6. Write `0x53455256` to word 0 to clear the record, then switch the power off.

Next, measure TP12 for calibration. Use a multimeter with an error within ±4 mV.

1. Restart the board at 5 V and 100 mA and repeat the temporary calibration from the previous section. Check that word 1 is 1 and word 5 is below 100 mV.
2. Write `0x54503132` to word 0 1 time. Read the steady value at TP12 within about 3 seconds.
3. After it switches off automatically, check that word 9 is 5, word 1 is 2 and word 5 is below 100 mV, then note word 15.
4. If the multimeter reading is outside 1.838–1.962 V, switch the power off and find the cause.
5. Check that the supply has discharged, then write `0x53455256` to word 0 to clear the record.

### Battery-side power and saving the calibration

1. Switch off and disconnect the 5 V supply. Connect the bench supply, set to 1.50 V and 300 mA, to the leads from J1 on the main board with the correct polarity.
2. Turn the power switch off for at least 1 second, then on. Check that TP2 and TP7 are within the ranges in the table.
3. Note the measured value at TP1 and the value of word 14.
4. Check the status light. Writing `0x4C450064` to word 0 gives 10% brightness, `0x4C4501F4` gives 50% and `0x4C4503E8` gives 100%. The light goes out automatically after 4.6 seconds. To turn it off sooner, write `0x4C450000`. It does not light while USB power is connected.
5. Turn the power switch off, then switch off and disconnect the bench supply.
6. Go back to 5 V at 100 mA through the rear USB-C connector. Write the measured values to words 16 to 19 and the matching nominal values to words 20 to 23. On the left hand, words 19 and 23 are not used.
7. Write `0x43414C32` to word 0. When word 9 becomes 4, reset the board and check that bit 2 of word 10 is 1 and that the corrected voltages are right.

| Value to calibrate | Word for measured value | Word for nominal value | Accepted range |
| --- | ---: | ---: | --- |
| System (TP7) | 16 | 20 | 2,700–3,400 mV |
| USB monitor point (TP6) | 17 | 21 | 4,500–5,250 mV |
| Battery (TP1) | 18 | 22 | 1,000–1,650 mV |
| Optical supply (TP12, right only) | 19 | 23 | 1,838–1,962 mV |

If the measured value divided by the nominal value is outside 0.94–1.06, find the cause before saving. Calibration values differ from board to board, so do not copy them between hands.

### Flashing the normal firmware

1. Switch the power off and check that TP1, TP2, TP6 and TP7 have fallen below 0.3 V. On the right hand, check TP12 too.
2. Using the same steps as for the test firmware, write omnis-left to `01L MAIN` and omnis-right to `02R MAIN`.
3. Keep `06R OPT` disconnected and run the board only on 5 V at 100 mA. Do not connect battery-side power until the lens, ball and cup are installed in the case.

The optical unit in the right hand starts when you press a right-hand key while the board is running on battery-side power. It does not start on 5 V power alone.

The default build of the normal firmware does not turn on the status light. No light at start-up is not a fault.

### Bench test

To run both hands at the same time, each hand needs its own 5 V supply limited to 100 mA. Do not connect any cells.

1. Connect J4 on `01L MAIN` to J1 on `04L CORNER` with the 8-pin harness.
2. Power both hands. They find and connect to each other automatically, so there is no pairing step between them. Do not run another Omnis nearby. If the right hand is not found, press a right-hand key 1 time.
3. In the computer's Bluetooth settings, choose "Omnis 39". No code is needed.
4. Set the computer's keyboard layout to US.
5. Lightly bridge the 2 terminals of each socket with tweezers and check that all 39 positions give the right character or action.
6. Turn the encoder shaft and check that the screen scrolls vertically. Do not fit the dial yet.

| Row | Left hand | Right hand |
| --- | --- | --- |
| Top | Q W E R T | Y U I O P |
| Home | A S D F G | H J K L ; |
| Bottom | Z X C V B | N M , . / |
| Thumb | Left thumb3, left thumb2, Space | Enter, right thumb2, right thumb3 |
| Left corner | Left click, right click, voice input | |

On a board that has not been calibrated, computer pairings made while on USB power are not saved and are lost when the power is switched off.

### Discharging and removing the test leads

1. Switch the power off and disconnect USB and the bench supply.
2. With TP3 as the reference, measure TP1, TP2, TP6 and TP7 and check that all are below 0.3 V. On the right hand, also measure TP12. On `03L·R USB`, measure TP1 with TP2 as the reference.
3. Apply a 100 Ω resistor for 1 second to any point at 0.3 V or more, then measure again.
4. Remove the test leads from J1 and level the pads. Remove the other test leads too, but keep those on TP2, TP3 and TP7, which you will use for "Power check before closing" in Phase 4.

## Phase 4: Installing everything in the case

Before you begin, remove all mock-ups and test parts. Do not insert the cells until the very end.

Each section that uses screws starts with their length and quantity. Take only the number needed for that section out of the bag for each length. Figure 4 shows where all 40 screws go.

### Main boards and plates

This section uses `01L MAIN`, `02R MAIN` and M2×5 (UC-0205) screws, 4 per hand, 8 in total. Each plate also has 2 inserts for M2×6, but leave those empty in this section.

1. Turn the plate upside down and insert 2 stepped keys per hand into the recesses on the back, thick end first. They are seated when the step sits 0.20 mm below the back of the plate.
2. `01L MAIN` goes on the left plate and `02R MAIN` on the right plate. Pass the thin ends of the keys through the locating holes in the board and lay the board on the back of the plate. If it does not sit flat, do not pull it down with the screws. Remove the burrs at the edges of the recesses.
3. From the back of the board, tighten 4 M2×5 screws per hand in a diagonal pattern.
4. From the front, check that all 18 holes line up with the sockets.

### Left encoder and control module

All 3 screw lengths come together around the left control module. Only the encoder retainer takes M2×12, and it takes 2.

| Part to fix | Screw | Quantity | When to tighten |
| --- | --- | ---: | --- |
| `05L ENC` ears | M2×5 (UC-0205) | 2 | Already tightened in Phase 2 |
| `04L CORNER` tubular retainers | M2×5 (UC-0205) | 2 | Step 5 of this section |
| Encoder retainer | M2×12 (UC-0212) | 2 | Step 6 of this section |
| Window-frame clamps | M2×6 (UC-0206) | 2 | Step 2 of the next section |

1. Look at the `05L ENC` you fixed to the retainer in Phase 2 and check that the 2 M2×5 screws in its ears are both tight.
2. Make sure the 8-pin harness is unplugged from `04L CORNER` and out of the way.
3. Support the retainer from below, line up the D-flat of the shaft with the dial, and press the dial on. Do not push while holding the encoder body. If it is so stiff that the force reaches 40 N before it goes on, stop.
4. Hold the retainer, `05L ENC`, dial, 3 wires and `04L CORNER` together, and insert them 32 mm from the back of the control module, perpendicular to the window face. Move both ends of the wires at the same time.
5. Place 2 tubular retainers over the large holes in `04L CORNER` and tighten 2 M2×5 screws.
6. Fix the encoder retainer with 2 M2×12 screws. Before tightening, check that the screws in your hand are longer than the others.
7. Check that no terminal and none of the 3 wires is pinched, then turn the dial through a full circle and check that it does not rub.
8. Support the board from behind and insert the 3 corner switches. The 2 click keys sit sideways.

![Four views with two screws each: 05L ENC ears with M2×5, encoder retainer with M2×12, 04L CORNER retainers with M2×5 and window-frame clamps with M2×6. The octagonal frame is at the bottom right.](./images/fig-07-left-encoder-mount.webp)

Figure 8. Screws around the left control module. The `05L ENC` ears and the `04L CORNER` retainers take 2 M2×5 each, the encoder retainer takes 2 M2×12 and the window-frame clamps take 2 M2×6. The octagonal frame goes in last, from the front.

### Left window-frame clamps and octagonal frame

Screws: M2×6 (UC-0206), 2 in total. They go into the installed inserts in the left upper shell.

1. With the corner caps off, fit the module into the window from inside the left upper shell.
2. Hook the 2 window-frame clamps over the flange and tighten 1 M2×6 screw in each through the bottom opening.
3. Point the dial window of the octagonal frame up and insert the frame from the front, perpendicular to the window. It is fixed when its 4 rear clips catch the shoulders of the module and the frame rests on the edge of the window. Do not use tape or glue.
4. Fit the 3 corner caps. Check that they do not touch the frame when fully pressed and that the dial turns. Use the 2 1.75u caps for the click keys and the 1 voice input cap, 14 mm square, for voice input.

### Placing the right cup

1. Bring the cup in at an angle from the bottom of the right upper shell, with its bezel and ball removed.
2. When it reaches the back of the window, move it the last 8 mm straight toward the window.
3. Support it where its flange meets the slope behind the window. The posts of the lower base hold the cup, so keep it in place by hand or with tape until the case is closed.

### Fitting the plates

Screws: M2×6 (UC-0206), 2 per hand, 4 in total. They are 1 mm longer than the M2×5 screws that hold the main boards, so do not mix them.

1. On the left only, connect the 8-pin harness first. Through the top opening, plug it into J1 on `04L CORNER`, then plug the other end into J4 on `01L MAIN`. Insert both perpendicular to the board.
2. Raise the low side of the plate by about 6° and slide the 2 tongues on the high side into the slots in the upper shell.
3. Lower the low side while pushing the plate toward the high side. On the left, look from below to check that the harness is not pinched.
4. Through the bottom opening, hold the driver perpendicular to the plate and tighten 1 M2×6 screw each into the front and rear inserts on the low side. That makes 4 for both hands.

### Inserting the switches

Insert the switches before closing the lower base. Once it is closed, you cannot support the boards from behind.

1. Check that the 2 terminals of each switch are straight.
2. Put a finger behind the board to support the socket and push the switches straight in, 1 at a time. Match the orientation in the Phase 2 table.
3. After inserting 18 on each side, check from the back that no terminal has folded and missed its hole.

![The top row shows four M2×5 screws for the main board, two M2×6 screws for the plate, and a switch with its cap. Below, the 18 left, 3 corner and 18 right caps are all the same black.](./images/fig-11-switches-and-thumb.webp)

Figure 9. Fitting the main boards, plates and switches. On each hand, 4 M2×5 screws hold the main board to the plate and 2 M2×6 screws hold the plate to the upper shell. In the thumb rows, Space on the left is turned 349° and Enter on the right is turned 11°.

### Rear USB boards and right optical board

Screws: M2×5 (UC-0205), 6 in total. The rear USB boards `03L·R USB` take 2 per hand and the right optical board `06R OPT` takes 2. All of them go into the installed inserts in the lower bases.

1. From inside the lower base, pass the knob of the power slider through the rear slot. Keep the forked arm up.
2. Turn `03L·R USB` with its back, the side with the name, facing down. Align the switch lever with the groove in the fork, and slide the board in horizontally while pressing lightly on the USB-C side. Once it clears the pins, lower it onto its seat. The board is 1.60 mm thick, with an upper limit of 1.70 mm.
3. Tighten 2 M2×5 screws per board. Check that solder on the back is not lifting the board.
4. With a USB cable plugged in, check that the knob clicks into both end positions. Once it has switched, do not push it any further.
5. Rest the edges of the LM18-LSI lens on the left and right steps of the right optical mount, with its lower end against the stop.
6. Turn `06R OPT` with its back, the side marked `B`, toward the lens. Press the sensor flat against the lens, fit the board holes over the locating pins and tighten 2 M2×5 screws. If the lens moves, or if the parts only meet when the screws pull them together, stop tightening and check the seats for burrs and the height of the solder.

![Exploded view of the lens, right optical board and two screws in front of the optical mount. At right, the rear USB board drops onto its seat, and the cup sits over the mount. Both board backs are shown.](./images/fig-08-right-sensor-and-cup.webp)

Figure 10. Fitting the rear USB board `03L·R USB` and the right optical board `06R OPT`. Each board takes 2 M2×5 screws. In the left view, the lens is light blue and the sensor is orange. The back of `06R OPT` faces the lens.

### Battery bay and battery wires

Screws: M2×5 (UC-0205), 4 per hand, 8 in total. They go into plastic pilot holes in the lower bases, not into inserts. Never use M2×6 here, because its tip comes close to the bottom of the hole.

Use the battery lug boards `07L·R LUG` and contacts that you soldered and insulated in Phase 2. Place the lower base with its inside up and its rear away from you.

1. Lower the positive IT-3SP into the rear slot and the negative IT-3SM into the front slot from directly above. Point the solder tongues to the left on the left hand and to the right on the right hand.
2. Turn `07L·R LUG` with the fuse up and its back, the side with the name, facing down. On the left hand, J1 (`LUG+`) is at the front left and J2 at the rear right. On the right hand, J1 is at the rear right and J2 at the front left.
3. Place `07L·R LUG` in the pocket behind the positive contact and fix its back to the seat with insulating double-sided tape.
4. Set the leaf spring on its seat. The seat is on the right side of the bay on the left hand and on the left side on the right hand. The hump faces the cell and the bent ends point up.
5. Move the 2 wires for the main board clear of the battery bay, turn the taller end of the cradle to the negative side and lower the cradle straight down.
6. From the inside, tighten 4 M2×5 screws a little at a time in a diagonal pattern. If a plastic hole strips, stop there.
7. Bring the positive wire almost straight up from J2 on `07L·R LUG` and lead it past F1 onto the roof of the cradle. The gap between F1 and the insulation is 0.260 mm on the left and 0.179 mm on the right. Do not press the insulation against F1, and do not fill the gap with adhesive.
8. Run the negative wire along the cell side of the front guide wall and onto the roof of the cradle.
9. With a multimeter, check continuity from the IT-3SP to the end of the positive wire and from the IT-3SM to the end of the negative wire, and check that the two poles are isolated from each other.

### Weights

After routing the wires, stack the 5 g weights in the compartments of the lower base. Positions are compartment centers, with x positive toward the inner side and y positive toward the rear.

| Compartment center (x, y) | Left | Right |
| --- | ---: | ---: |
| (41.5, 9.4) mm | 9 | 8 |
| (59.75, 13.1) mm | 9 | No compartment |
| (77, 31) mm | 9 | 8 |
| (58, −5) mm | 8 | 4 |
| Total | 35 weights, 175 g | 20 weights, 100 g |

The weights are metal, so check that they do not touch the battery wires or screws.

### Connecting the harnesses

![Upper shells lifted off the lower bases to show the inside. Labels mark four upward-facing connectors on the left and three on the right, and colors separate the harnesses.](./images/fig-09-internal-wiring-harness.webp)

Figure 11. Harness routing. Yellow is the 7-pin USB harness, blue is the 4-pin power switch harness, red marks the harnesses to `04L CORNER` and `06R OPT`, and green marks the 3 encoder wires. The battery wires are not shown.

1. Before the battery wires are connected, hold the upper shell and lower base parallel, 48 mm apart. On the right, support the cup as well.
2. Insert the plugs on the main board side. These are J2 and J3 on `01L MAIN`, and J2, J3 and J5 on `02R MAIN`. Together with J4 on the left, which you connected earlier, this fills all the upward-facing connectors: 6 on the main boards and 1 on `04L CORNER`, 7 in total.
3. Insert the plugs into the upward-facing connectors perpendicular to the board. Keep the wires straight for 3.01 mm from the exit.
4. Insert the plugs on `03L·R USB` parallel to the board, using fine tweezers. The 4-pin plug goes to J3 and the 7-pin plug to J2.
5. On the right hand, with `06R OPT` connected, check that there is no short between TP12 (1V9) and TP3 (G) or between TP7 (SYS) and TP3 (G).

Plugs go straight down on the main boards and `04L CORNER`, but horizontally on `03L·R USB`. Pushing at an angle bends the terminals.

### Soldering the battery wires

1. Disconnect all power and check that TP1, TP2, TP6 and TP7 are below 0.3 V.
2. Solder the positive wire to pin 1 (BAT+) and the negative wire to pin 2 (BAT-) of J1 on the main board. Never connect pin 2 directly to GND.
3. Check that there is no short between pin 1 and pin 2, or between pin 2 and TP3 (G).
4. In the narrow outline just in front of J1, fix the insulation of the 2 wires with neutral-cure silicone.
5. Once it has cured, pull each wire along its axis with 5 N for 10 seconds and check continuity again.

After soldering the battery wires, do not open the case wide. If you need to open it by 48 mm for maintenance, first take the cell out through the bottom lid and detach the 2 wires from J1.

### Power check before closing

With the battery wires in the case, check that the board starts from the battery contacts. Support the upper shell slightly above the lower base so that the test leads are not pinched.

1. Fix the ends of the leads from TP2, TP3 and TP7 so that they cannot touch each other.
2. On the right hand, unplug the optical wires from J5 on `02R MAIN`. This keeps the sensor unpowered while the case is open. Do not press any right-hand keys during this check either.
3. Turn the power switch off, open the bottom lid and connect a bench supply, set to 1.50 V and 300 mA, to the IT-3SP and IT-3SM with the correct polarity.
4. Turn the power switch on and check that TP2 is 2.824–3.113 V and TP7 is 2.818–3.113 V.
5. Turn the power switch off and disconnect the bench supply. When TP2 and TP7 have fallen below 0.3 V, remove the test leads.
6. On the right hand, open the case only as far as the battery wires allow without being pulled, and plug J5 back in.

Do not repeat this measurement with a real AA cell until you have met "Conditions for inserting AA cells" in Phase 5. Even then, attach the test leads before inserting the cell and measure at their far ends.

### Base screws

Screws: M2×6 (UC-0206), 3 per hand, 6 in total. If both hands are assembled up to this point, these 6 are the only screws left. If any M2×5 or M2×12 remain, compare with Figure 4 and find the missing screw before closing the case.

1. On the right, remove the ball and bezel and support the cup. Move the harnesses clear of the screw holes and weights, and align the outer rib of the lower base with the opening of the upper shell. On the right, make sure the posts end up behind the cup.
2. Check without screws that the case closes with no gap. If it does not, a wire is pinched. Do not force it. Open the case and fix the wire.
3. Insert 3 M2×6 screws per hand from the bottom. Start all 3 loosely, then tighten them in turn. Do not use washers.
4. Check all 39 keys and the dial again. Power the hands through USB at 5 V and 100 mA.

![Both cases seen from below. On the left, the base is separated to show three M2×6 screws and six circled recesses. On the right, the closed case has its three screws and six rubber feet in place.](./images/fig-10-base-closure-screws.webp)

Figure 12. Base screws and rubber feet. The base takes 3 M2×6 screws per hand. The rubber feet go in the center of the 6 recesses on each hand.

### Screw length summary

After tightening the base, count the screws you have left. If you have used all 26 M2×5, 12 M2×6 and 2 M2×12, none has been missed.

| Length | Used for | Quantity |
| --- | --- | ---: |
| M2×5 | 8 on `01L MAIN` and `02R MAIN`, 4 on `03L·R USB`, 8 on the battery cradles, 2 on the `04L CORNER` retainers, 2 on the `05L ENC` ears, 2 on `06R OPT` | 26 |
| M2×6 | 6 on the base, 4 between the plates and upper shells, 2 on the left window-frame clamps | 12 |
| M2×12 | 2 on the left encoder retainer | 2 |

If an M2×6 screw is used where an M2×5 belongs, its tip comes close to the bottom of the hole. Always use M2×5 screws for the battery cradles.

## Phase 5: Finishing and first use

### Keycaps and rubber feet

| Cap | Quantity | Location |
| --- | ---: | --- |
| 1u | 34 | 30 character keys, left thumb2 and thumb3, right thumb2 and thumb3 |
| 1.25u | 2 | Left Space, right Enter |
| 1.75u | 2 | 2 click keys at the left corner |
| Voice input cap | 1 | Left corner |

1. Push each cap on from directly above and check, 1 at a time, that it returns without touching its neighbors.
2. Clean any stringing and dirt from the recesses on the bottom, and check the fit before sticking the feet on.
3. Stick 6 rubber feet per hand in the center of the recesses. Check that all 6 touch the desk and that the keyboard does not rock when you type.

### Ball and bezel

Switch the power off and unplug the USB cable first. Turning directions are as seen facing the front of the ball.

1. Lightly wipe the support balls and the optical window in the cup with a soft, dry cloth.
2. Turn the window up and place the 55 mm ball in it.
3. Turn the bezel 18° clockwise and insert its 3 clips into the slots. Turn it 18° counterclockwise until its sides line up with the window.
4. With a hand ready to catch the ball, check that it turns easily and does not fall out when tilted.

![Bezel, dark 55 mm ball and right cup in a column, with an arrow for the 18° counterclockwise turn. At right, a circle marks where to press the lid, and an AA cell goes in negative end first.](./images/fig-12-ball-bezel-and-aa-install.webp)

Figure 13. Fitting the ball and AA cells. Insert the bezel turned 18° clockwise, then turn it 18° in the direction of the arrow to lock it. The red circle at the top right marks the dimple you press to open the lid. Push the negative end of the cell against the spring first, then lower the positive end.

Test the trackball after the case is closed and the ball and bezel are fitted.

1. Open the bottom lid of the right hand and connect a bench supply, set to 1.50 V and 300 mA, to the IT-3SP and IT-3SM with the correct polarity. Keep the USB cable unplugged.
2. Turn the power switch on, wait at least 2 seconds and press a right-hand key 1 time.
3. Roll the ball up, down, left and right and check that the pointer moves the same way.
4. Turn the power switch off, then disconnect the bench supply.

### Conditions for inserting AA cells

On your first build, do not insert real cells until you have confirmed the following items. These tests use dedicated fixtures, an oscilloscope and a current-limited supply. Do not reproduce a short circuit with a real cell or computer.

| Item | Pass condition |
| --- | --- |
| Insulation and pull strength of the battery wires | No damage to the insulation, and continuity is unchanged after a pull of 5 N for 10 seconds |
| Short circuit after F1 | The fuse works on each hand, and the insulation neither deforms nor melts |
| Short circuit at the end of the optical wires in the right hand | The power shuts off within the set time, and no record of a normal shutdown remains |
| Transients and heating of the optical supply in the right hand | Waveforms and temperatures are within the limits of the parts |
| Protection circuits and board temperature | Shutoff and plug waveforms and temperatures are within the design range |
| Resistance of the USB path | Host and cable 2.500 Ω or less, board and harness 0.590 Ω or less |

If you have no fixtures and cannot run these tests, use the keyboard without cells, powered through USB at 5 V and 100 mA. The trackball in the right hand will not work in this state. Do not connect the left hand to a computer with a USB cable for typing until the USB path resistance has passed. Until then, connect to the computer over BLE.

### Inserting the AA cells

1. Disconnect the USB cable and bench supply and turn the power switch off.
2. Work on a single hand at a time. Press the round dimple in the lid and lift the lid off by its opposite edge.
3. Match the "+" and "−" on the cell and cradle, and insert the negative end first at an angle. Push against the spring and lower the positive end.
4. Hook the 2 clips on the dimple side and close the lid.
5. Turn the power switch on and check for smoke, smells and heat. If you see smoke or fire, do not touch the keyboard, move away and follow rule 2 in "Safety rules". If there is only a smell or heat, turn the power switch off and do not use the keyboard until you know the cause.
6. Do the same with the other hand.

Use these steps to replace the cells too. Leave the base screws and rubber feet in place. The circuit is designed to protect the boards if a cell is inserted backward, but check the polarity every time. If you will not use the keyboard for a long time, turn the power switch off and remove the cells. A small current flows from the cells even when the switch is off.

### Connecting to a computer and basic controls

Choose "Omnis 39" in the computer's Bluetooth settings. You can switch between up to 3 connections. Set the keyboard layout to US.

| Control | Input |
| --- | --- |
| Space, Return | Release left Space or right Enter in less than 300 ms |
| Numbers and symbols | Hold Space or Enter and press a character key |
| Shift | Left thumb2 |
| Command on Mac, Ctrl on Windows | Left thumb3 |
| Option, Alt | Right thumb3 |
| Arrow keys | Hold right thumb2 (Nav) and press I, J, K or L |
| Next connection | Hold Nav and press B |
| Switch priority between USB and BLE | Hold Nav and press N |
| Switch between Mac and Windows | Hold Nav and press M or comma. Starts in Mac mode |
| Left click, right click | 2 click keys at the left corner |
| Voice input | Sends Ctrl+Option+Space on Mac and Ctrl+Shift+Space on Windows |
| Vertical scroll | Turn the dial |
| Horizontal scroll | Hold left thumb2 and turn the dial |
| Volume | Hold Nav and turn the dial |

On battery power, each hand switches off after 30 minutes without input. Press a key to wake it. You can also switch the right hand off by holding Y, P and Enter for 5 seconds and then releasing them. After the power source changes, wait at least 2 seconds and press a right-hand key 1 time to start the trackball.

### Cleaning

Switch the power off, remove the ball and wipe the ball and optical window with a soft cloth. Leave the support balls in place and wipe them lightly without catching the cloth on the clips. After refitting, check the bezel lock and the ball's rotation.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| Only 1 key does not respond | Bent switch terminals, socket solder joints, a missed 180° turn |
| The 3 corner keys and the dial do not respond | 8-pin harness between `01L MAIN` J4 and `04L CORNER` J1 |
| Only the dial does not respond | 3 wires between `04L CORNER` J2 and `05L ENC` J1. From pin 1, the order should be A, B, GND |
| No key on the right hand works | Right-hand power, distance between the hands, another Omnis nearby. Press a right-hand key 1 time and wait for the connection |
| The trackball does not work | Did you unplug USB, switch to battery-side power, wait at least 2 seconds and press a right-hand key? Has the right hand been calibrated? |
| Only the ball has stopped on a calibrated right hand | The protection may have tripped. Remove the cause, power the right hand over USB and hold N, / and Enter for 5 seconds to clear it |
| The ball feels heavy or catches | Whether all 3 support balls are fully seated, the cup version, fibers on the clips, bezel orientation |
| The ball falls out | Whether the sides of the bezel line up with the window |
| The bezel does not go in | Whether its short side is up and it is turned 18° clockwise |
| USB-C moves when plugging in or out | 2 M2×5 screws on `03L·R USB`, solder on the shell tabs |
| A screw stops partway, or a part stays loose after tightening | Whether the screw length matches Figure 4, and whether an insert is tilted or stands above the seat |
| The base does not close | Pinched harnesses, position of the cup and posts, plugs on `03L·R USB` |
| The lid does not close | Whether both ends of the leaf spring are in the cradle slots, and whether you hooked the clips on the dimple side first |
| The status light stays off at power-on | The default firmware does not light it. This is not a fault |
| Pairings disappear when the power is switched off | Whether you saved the calibration values |
| A voltage is outside the range in the table | Stop the power. Check for solder bridges, part orientation and harness pin numbers. Do not raise the current limit |

## Links

- [Omnis product page](https://e-sp9.dev/omnis)
- [Case and firmware repository](https://github.com/e-sp9/omnis-keyboard)
- [All 3MF files](https://github.com/e-sp9/omnis-keyboard/tree/main/case/a/3mf)
- [All STL files](https://github.com/e-sp9/omnis-keyboard/tree/main/case/a/stl)
- [Case README](https://github.com/e-sp9/omnis-keyboard/blob/main/case/a/README.md)
- [Firmware README](https://github.com/e-sp9/omnis-keyboard/blob/main/firmware/README.md)

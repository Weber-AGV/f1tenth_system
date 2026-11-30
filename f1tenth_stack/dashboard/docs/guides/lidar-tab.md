# The LiDAR tab: a user guide

How to check the LiDAR on its own page: whether it is healthy, what it reports about itself, what it sees right now, and what its driver says.

This guide is for **anyone checking or using the LiDAR**: before a run, when the car will not see obstacles, or when writing code that reads `/scan`. The map itself (Lines, Detailed, ranges, Select beams) works the same as on the Overview and is explained in the [Overview guide](overview-tab.md#lidar). The other tabs have their own guides: [Overview](overview-tab.md), [Drive](drive-tab.md), [Controller](controller-tab.md) and [Advanced](advanced-tab.md).

![The LiDAR tab on robot 6: the map, and the four cards beside it](images/lidar-tab/01-lidar-tab.jpg)

*The screenshots in this guide are from a real car, robot 6, on 2026-11-30, with the Hokuyo UST-10LX most cars have. The red "very close" warning is real: something was sitting about 0.25 m in front of the car on the bench.*

## Contents

1. [What is on the tab](#what-is-on-the-tab)
2. [The map](#the-map)
3. [Sensor health](#sensor-health)
4. [Scan settings](#scan-settings)
5. [Live readings](#live-readings)
6. [Driver diagnostics](#driver-diagnostics)
7. [Full screen](#full-screen)
8. [When something is wrong](#when-something-is-wrong)

## What is on the tab

The LiDAR is a laser scanner on the front of the car, on its own Ethernet cable. It turns 40 times a second and measures the distance to everything around it in a 270° fan: 1081 distances per turn, published on the ROS topic `/scan` by its driver, `urg_node`.

The tab has two halves:

- **On the left, the LiDAR card**: the same card as on the Overview. Opening the LiDAR tab moves it here, bigger; going back puts it back on the Overview. Its view, range and other settings carry over.
- **On the right, four cards** that only this tab has: [Sensor health](#sensor-health), [Scan settings](#scan-settings), [Live readings](#live-readings) and [Driver diagnostics](#driver-diagnostics).

The tab only redraws while it is open, so leaving it open in the background costs nothing.

## The map

Everything about the map is in the [Overview guide](overview-tab.md#lidar): **Lines** draws the outline of everything the LiDAR sees, **Detailed** draws each return with obstacle labels and a sweep, **Range** zooms, **Select beams** picks a range of `/scan` indexes for your own code, **Warnings** turns the red and amber circles on or off, and **Center** puts the car back in the middle after dragging.

![The Detailed view, with the closest distance in each direction and the nearest objects](images/lidar-tab/06-detailed.jpg)

In **Detailed**, the panel under the map shows:

- **The banner**: the worst direction, for example **DANGER: 0.22 m left**. Red is under 0.3 m, amber under 1 m, **ALL CLEAR** otherwise.
- **Closest in each direction**: left, front-left, front, front-right and right, each with its distance and DANGER, WARN or CLEAR.
- **Nearest objects**: the five closest things, numbered like the labels on the map, with distance, direction and width. An object coming closer says **approaching**.
- **Scan rate**: how many scans *this page* receives a second, about 5. The page asks for at most 5 a second to save Wi-Fi; the LiDAR itself runs at 40, which [Sensor health](#sensor-health) shows.
- **Ignore angles**: angles to leave out, for parts of your own car the LiDAR can see. For example `120:135, -135:-120` ignores 15° at each back corner. Positive is left.

## Sensor health

![Sensor health: all five checks pass](images/lidar-tab/02-sensor-health.jpg)

The page's verdict on the LiDAR, from five checks. **Healthy** when all pass; **Needs attention** when any fails, with the failing ones marked ✖.

| Check | Passes when | If it fails |
|---|---|---|
| Driver (/urg_node) is running | `urg_node` is in the list of running nodes | The driver crashed or never started. Restart from the Advanced tab |
| One driver publishing /scan | Exactly one node publishes `/scan` | **Nothing**: the driver is up but could not connect to the LiDAR (see the ping check). **Two or more**: a left-over driver from an earlier run holds the LiDAR's one connection. Run `pkill -f urg_node_driver` on the car, then restart |
| Scans arriving | A scan reached the page in the last 2 seconds | The LiDAR stopped sending, or the Wi-Fi to the car is struggling (check the footer's Wi-Fi) |
| Scan rate | The driver's own measured rate is inside its limits (38 to 42 Hz for a 40 Hz LiDAR) | Usually a cable or power problem. The limits come from `diagnostics_tolerance` in the car's `sensors.yaml` |
| LiDAR answers ping | The car can reach the LiDAR's address (`192.168.0.10`) over its cable | The cable is out or the LiDAR has no power. Check both ends of the Ethernet cable and the LiDAR's light |

The ping is re-checked every 10 seconds, so it can take that long to change after you plug a cable back in.

## Scan settings

![Scan settings, as the LiDAR reports them](images/lidar-tab/03-scan-settings.jpg)

What the LiDAR says about itself, read from the newest `/scan`. These are set by the driver on the car (`f1tenth_stack/config/sensors.yaml`), not on this page.

| Row | Means |
|---|---|
| Frame | The coordinate frame the scan is in: `laser`, which sits 0.27 m ahead of the car's centre |
| Beams per scan | How many distances each scan has: 1081. This is the length of `ranges[]` in your code |
| Field of view | How wide the fan is: 270° |
| Start angle / End angle | Where the fan starts and ends: -135° (right) to 135° (left). Index 0 is the right end, 540 straight ahead, 1080 the left end |
| Angle step | The angle between two neighbouring beams: 0.25° |
| Range limits | The shortest and longest distance the driver accepts; anything outside reads as no return. The UST-10LX shows 0.02 to 30 m, but it is rated to see about 10 m: past that, returns get sparse |
| Time per scan | How long one turn takes: 25 ms, which is 40 scans a second |
| Time per beam | How long one beam takes |
| Intensities | Whether the scan includes how strongly each beam came back. Off on our cars (`publish_intensity: false`) |

When writing code, the index of the beam at an angle is `(angle - start angle) / angle step`. For example, 90° left is `(90 + 135) / 0.25 = 900`. **Select beams** on the map does this for you.

## Live readings

![Live readings from the newest scan](images/lidar-tab/04-live-readings.jpg)

Numbers from the newest scan, with how long ago it arrived at the top right:

- **Beams with a return**: how many of the 1081 beams hit something in range. A few hundred missing outdoors or across a big room is normal; most of them missing means something is covering the LiDAR.
- **Nearest / Farthest**: the shortest and longest distance in the scan.
- **Rate (driver)**: the LiDAR's real rate, measured by its driver: about 40 Hz.
- **/scan messages seen**: how many scans this page has received since it connected. It should keep going up.

## Driver diagnostics

![The driver's own reports on /diagnostics](images/lidar-tab/05-driver-diagnostics.jpg)

What `urg_node` itself reports on `/diagnostics`, one row per report, with its level (OK, WARN, ERROR) and message:

- **Hardware Status**: the LiDAR's own state. **Streaming** is normal.
- **Laser Scan topic status**: whether the scan rate is inside its limits. This is where the Scan rate check above gets its numbers.

A row the driver has not sent yet is not listed. The full set of values in each report (serial number, firmware, error counts) is under **ROS Diagnostics** on the [Advanced tab](advanced-tab.md#ros-diagnostics).

## Full screen

![The LiDAR map filling the screen](images/lidar-tab/07-full-screen.jpg)

**Full screen** in the map's toolbar, or the **F** key on this tab, fills the screen with the map. **Exit full screen**, F again or **Esc** puts it back. It works the same from the Overview's LiDAR card, with the button (on the Overview, F opens the driving view instead).

## When something is wrong

| What you see | Likely cause | What to do |
|---|---|---|
| **Needs attention**, ping ✖ | The LiDAR's cable is out or it has no power | Check the Ethernet cable at both ends and the LiDAR's power |
| **Needs attention**, ping ✔ but nothing publishing `/scan` | The driver cannot connect: often a left-over driver still holds the LiDAR's one connection | `pkill -f urg_node_driver` on the car, then restart from the Advanced tab |
| Two drivers publishing `/scan` | A driver from an earlier run never stopped | Same as above |
| Scans arriving ✖, everything else ✔ | The Wi-Fi to the car, not the LiDAR | Check the footer's Wi-Fi and the latency |
| The map shows a wall that is not there, right next to the car | Part of the car itself, seen by the LiDAR | Enter its angles in **Ignore angles** (Detailed view) |
| Very close: something behind-left (or right) all the time | The car's own frame or a cable behind the LiDAR | The same: ignore those angles |

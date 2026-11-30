# Running this on other cars

What this repo expects of a car, for anyone running it outside Weber State, or on a car with different parts: the hardware we use, what the car needs, what is specific to Weber State and where to change it, the network, and the optional extras.

Weber State's own cars are set up by [robot-commissioning](https://github.com/wsu-roboracer/robot-commissioning), and a car that is already set up only needs [Setting up another car](f1tenth_stack/dashboard/README.md#setting-up-another-car) in the dashboard README.

## Contents

- [The hardware we use](#the-hardware-we-use)
- [What the car needs](#what-the-car-needs)
- [What to change on another car](#what-to-change-on-another-car)
- [The network](#the-network)
- [Optional extras](#optional-extras)
- [Where everything else is](#where-everything-else-is)

## The hardware we use

| Part | What we use | Where the code depends on it |
|---|---|---|
| Chassis | Traxxas Slash 4x4 | Its speed and steering calibration (`speed_to_erpm_gain`, `steering_angle_to_servo_gain` and `_offset`) is in `f1tenth_stack/config/vesc.yaml`; another chassis needs it measured again |
| Computer | NVIDIA Jetson Orin Nano, JetPack 6.2 (Ubuntu 22.04, kernel 5.15.148-tegra) | The temperature check reads Linux's thermal zones (any computer); the GPU check reads Jetson-only files and shows no reading elsewhere |
| Motor controller | VESC 6 MkVI, over USB | `vesc` submodule (`vesc_driver`), `config/vesc.yaml` |
| Lidar | Hokuyo UST-10LX, on its own Ethernet cable | `urg_node`, `config/sensors.yaml`. For a SICK lidar see the [top README](README.md#sick-lidar) |
| Camera | Intel RealSense D435i | Read as a plain webcam by GStreamer (`/dev/video4` by default), not through ROS. Any webcam works; `use_camera:=false` leaves it out |
| Controller | PS4 controller (DualShock 4) over Bluetooth | `config/joy_teleop.yaml`: L1 drives by hand, R1 lets autonomous commands through. Off-brand pads work too, see [ds4-pair](scripts/ds4-pair/README.md) |
| Battery | 3S LiPo | The dashboard's battery colours assume 3S (green above 11.6 V, red below 11.1 V) |

**Other parts we have checked.** One of our cars (robot 14) has a Jetson Orin NX, a Hokuyo UTM-30LX-EW lidar and a RealSense D455, and runs with no changes: the UTM-30LX-EW speaks the same protocol to `urg_node` and gives the same scan (1081 points over 270 degrees, 40 times a second, out to 60 m instead of 10 m), and the D455's colour stream is also `/dev/video4` and streams in the format bringup asks for (640x480 YUY2 at 30 fps). Tested on 2026-11-30: a clean `git pull` and build following the dashboard README, then bringup: every node up, `/scan` at 40 Hz with 1081 points, the camera streaming, and the dashboard healthy, including the LiDAR tab.

The mechanical and electrical build (deck, mounts, wiring) is in the [robot build manual](https://wsu-roboracer.github.io/robot-build-manual/) ([source](https://github.com/wsu-roboracer/robot-build-manual)).

## What the car needs

**Installed first:** Ubuntu 22.04 with ROS 2 Humble (JetPack 6.2 on a Jetson) and this repo built, with its submodules at the pinned commits. The [ROS 2 install guide](https://docs.ros.org/en/humble/Installation/Ubuntu-Install-Debs.html) covers ROS, and [Setting up another car](f1tenth_stack/dashboard/README.md#setting-up-another-car) has the clone, `rosdep` and build commands; Weber State's [robot-commissioning](https://github.com/wsu-roboracer/robot-commissioning) does all of it in one command.

**Checks before the first bringup.** Things this repo relies on that an install does not always set up. Each says how to check it.

1. **The VESC as `/dev/sensors/vesc`**, which `config/vesc.yaml` expects. Check: `ls -l /dev/sensors/vesc`. If missing, put this line in `/etc/udev/rules.d/99-vesc.rules` and replug the VESC:

   ```text
   KERNEL=="ttyACM[0-9]*", ACTION=="add", ATTRS{idVendor}=="0483", ATTRS{idProduct}=="5740", MODE="0666", GROUP="dialout", SYMLINK+="sensors/vesc"
   ```

2. **A fixed address on the lidar's cable.** The UST-10LX answers at `192.168.0.10`. Check: `ping -c 3 192.168.0.10`. If it fails, give the wired port (`nmcli device` names it; ours is `enP8p1s0`) an address on the same network:

   ```bash
   sudo nmcli con add type ethernet ifname enP8p1s0 con-name Hokuyo ipv4.method manual ipv4.addresses 192.168.0.15/24
   ```

3. **The login user in the `input` group**, or ROS cannot read the controller. Check: `id` lists `input`. If not, `sudo usermod -aG input $USER`, then log out and back in.
4. **A `ROS_DOMAIN_ID` no other car on the network uses**, in `~/.bashrc`. Check: `echo $ROS_DOMAIN_ID`. Without it, cars on the same network see each other's nodes and topics.
5. **The camera as a video device.** Check: `v4l2-ctl --list-devices`; bringup reads `/dev/video4` unless told `camera_device:=<the colour stream's device>`. librealsense and realsense-ros are only needed for depth or ROS image topics, not for the dashboard.

Then `ros2 launch f1tenth_stack bringup_launch.py`, and open `http://<car's address>:8000/dashboard.html` from a laptop on the same network. The dashboard shows which parts work; its README's [Troubleshooting](f1tenth_stack/dashboard/README.md#troubleshooting) covers the usual first-day problems.

## What to change on another car

| What | Weber State's value | Where to change it |
|---|---|---|
| Car names and logins | `F1-WSU-N`, login `f1-wsu-N` | Nothing needs them except the [bringup-at-boot service](f1tenth_stack/dashboard/README.md#start-bringup-at-boot-optional), which works out `ROS_DOMAIN_ID` from the login. Other names: put `ROS_DOMAIN_ID=<id>` in `~/.config/f1tenth-bringup.conf` |
| `ROS_DOMAIN_ID` | 200 + the car's number | `~/.bashrc` on each car |
| The page's list of cars | `F1-WSU-1` to `F1-WSU-14` at `192.168.1.201` to `.214` | `ROBOTS` in `f1tenth_stack/dashboard/js/config.js`. Only for switching cars from one page: a page opened from a car's own address needs no list |
| Camera device | `/dev/video4` | `camera_device:=` on the bringup command line |
| Lidar address | `192.168.0.10`, Jetson at `192.168.0.15` | `config/sensors.yaml` (`ip_address`) and the wired port's address (checks before the first bringup, step 2) |
| Battery and temperature colours | Signed off by Prof. Scott Hadzik for our 3S packs | The [Ranges](f1tenth_stack/dashboard/README.md#ranges-what-is-green-yellow-and-red) table says where each line is set |
| Deadman buttons | L1 by hand, R1 for autonomous | `config/joy_teleop.yaml`; `JOY_DEADMEN` in `f1tenth_stack/system_diagnostics.py` and `JOY_L1` / `JOY_R1` in `dashboard/js/estop.js` must match |

## The network

The cars and the laptops that open the dashboard must be on the same network and able to reach each other: ports 8000 (the page), 9090 (rosbridge), 8082 (the camera) and 22 (SSH). The page works out the car's address from wherever it was opened, and the bringup-at-boot service waits for any Wi-Fi network, so nothing else names a network.

**rosbridge has no password.** Anyone who can reach port 9090 can drive the car. Use a network you trust.

What helps: a fixed address per car (a DHCP reservation for each car's Wi-Fi MAC address), so the page's list of cars stays right.

When the cars move to another network (at Weber State, from the lab's own network to the campus Wi-Fi):

1. Update `ROBOTS` in `f1tenth_stack/dashboard/js/config.js` with the cars' new addresses.
2. Check with the network's owners that devices may talk to each other (some campus networks block that, "client isolation"), and that each car keeps its address.
3. If students run `ros2` commands from their laptops against a car, the network must also pass multicast, which ROS 2 uses to find nodes. The dashboard does not need it.

## Optional extras

- **[Bringup at boot](f1tenth_stack/dashboard/README.md#start-bringup-at-boot-optional)**: a service, installed but off, for demos where nobody opens a terminal.
- **[ds4-pair](scripts/ds4-pair/README.md)**: for an off-brand PS4 controller that pairs but never reconnects.
- **Steam Deck**: drive from the Deck's browser with its own sticks. Setup is in [robot-diagnostics' Steam Deck guide](https://github.com/wsu-roboracer/robot-diagnostics/blob/main/docs/guides/steam-deck-setup.md); what changes on the page is in the dashboard README's [driving view](f1tenth_stack/dashboard/README.md#the-driving-view).
- **[robot-diagnostics](https://github.com/wsu-roboracer/robot-diagnostics)**: where the dashboard is developed, with a way to run it without bringup (`start_diagnostics.sh`), the design notes and research behind it, and a diagnostics HAT (a circuit board with LEDs and buttons for the Jetson).

## Where everything else is

- [Top README](README.md): the driver stack, its topics and parameters.
- [Dashboard README](f1tenth_stack/dashboard/README.md): running the dashboard, every check, the ranges, troubleshooting, known gaps.
- [Dashboard guides](f1tenth_stack/dashboard/docs/guides/): the Overview, Drive, Advanced and Controller tabs, with pictures.
- [Robot build manual](https://github.com/wsu-roboracer/robot-build-manual): the hardware build.
- [Course site](https://github.com/wsu-roboracer/cs6300-course-site): the CS 6300 labs that use these cars.

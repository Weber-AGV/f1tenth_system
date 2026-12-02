# f1tenth_system

Drivers onboard f1tenth race cars. This branch is under development for migration to ROS2. See the [documentation of F1TENTH](https://f1tenth.readthedocs.io/en/foxy_test/getting_started/firmware/index.html) on how to get started.

Running this on a car outside Weber State, or with different parts: [RUNNING_ON_OTHER_CARS.md](RUNNING_ON_OTHER_CARS.md) (the hardware we use, what the car needs, and what is specific to Weber State).

## Cloning submodules
If you clone this repository, make sure to clone the submodules as well. You can do this by running:

```bash
git submodule update --init --recursive
```

This checks out each submodule at the commit this repo pins, which is the version tested with it. (`--remote` would move each one to the newest commit on its branch instead, including changes nobody has tested here.)

## Deadman's switch
On Logitech F-710 joysticks, the LB button is the deadman's switch for teleop, and the RB button is the deadman's switch for navigation. You can also remap buttons. See how on the readthedocs documentation.

## Sick Lidar

Note that sick_scan_xd does not have an apt package for ROS2 foxy, you can try installing [from source](https://github.com/SICKAG/sick_scan_xd). Follow these steps to install sick_scan_xd on Linux for ROS 2 Humble:

```
sudo apt update
sudo apt-get install ros-humble-sick-scan-xd
```

**Warning:** Make sure to use the `sick_tim_5xx.launch` file located in the `f1tenth_stack` package's launch directory:

`<f1tenth_stack>/launch/sick_tim_5xx.launch`

Bring up with `ros2 launch f1tenth_stack sick_bringup_launch.py`. This file is an updated version of the original `sick_tim_5xx.launch` file that changes the "frame_id" to "laser" and "tf_base_frame_id" to "base_link", which is compatible with the slam_toolbox and particle filter. You will still need to set the IP address of the lidar in the launch file.

Bring up with `ros2 launch f1tenth_stack sick_bringup_launch.py`

See the [documentation of F1TENTH](https://f1tenth.readthedocs.io/en/foxy_test/getting_started/firmware/index.html) on how to get started.

### Getting SICK Lidar IP

The lidar is delivered with a standard IP address. There are two ways to read or change the IP address:

1. **Using a Windows Computer :** Install [SICK SOPAS ET](https://www.sick.com/de/de/sopas-engineering-tool-2018/p/p367244) and follow [the instructions in the sick_scan_xd package](https://github.com/SICKAG/sick_scan_xd?tab=readme-ov-file#starting-with-a-new-lidar).

2. **Using a Linux Computer :** You can scan the network for the lidar IP address using the following command:

```bash
nmap -sn
```

If you have a SICK lidar connected to the network, you will see the IP address of the lidar in the output.

## Topics

### Topics that the driver stack subscribe to
- `/drive`: Topic for autonomous navigation, uses `AckermannDriveStamped` messages.

### Sensor topics published by the driver stack
- `/scan`: Topic for `LaserScan` messages.
- `/odom`: Topic for `Odometry` messages.
- `/sensors/imu/raw`: Topic for `Imu` messages.
- `/sensors/core`: Topic for telemetry data from the VESC

## External Dependencies

1. ackermann_msgs [https://index.ros.org/r/ackermann_msgs/#humble](https://index.ros.org/r/ackermann_msgs/#humble).
2. urg_node [https://index.ros.org/p/urg_node/#humble](https://index.ros.org/p/urg_node/#humble). This is the driver for Hokuyo LiDARs.
3. joy [https://index.ros.org/p/joy/#humble](https://index.ros.org/p/joy/#humble). This is the driver for joysticks in ROS 2.
4. teleop_tools  [https://index.ros.org/p/teleop_tools/#humble](https://index.ros.org/p/teleop_tools/#humble). This is the package for teleop with joysticks in ROS 2.
5. vesc [GitHub - f1tenth/vesc at ros2](https://github.com/f1tenth/vesc/tree/ros2). This is the driver for VESCs in ROS 2.
6. ackermann_mux [GitHub - f1tenth/ackermann_mux: Twist multiplexer](https://github.com/f1tenth/ackermann_mux). This is a package for multiplexing ackermann messages in ROS 2.
7. rosbridge_suite [https://index.ros.org/p/rosbridge_suite/#humble-overview](https://index.ros.org/p/rosbridge_suite/#humble-overview). This is a package that allows for websocket connection in ROS 2. The diagnostics dashboard reads ROS through it. If it is missing, `rosdep install --from-paths src --ignore-src -r -y` installs it (it is declared in `f1tenth_stack/package.xml`).
8. GStreamer [https://gstreamer.freedesktop.org/documentation/](https://gstreamer.freedesktop.org/documentation/). Streams the camera to the diagnostics dashboard, using the v4l2src, videoconvert, jpegenc, multipartmux and tcpserversink elements. It comes with the Jetson's Ubuntu image; if it is missing, the same `rosdep install` command installs it.

## Package in this repo

1. f1tenth_stack: maintains the bringup launch and all parameter files, and the diagnostics dashboard (`f1tenth_stack/dashboard`)

## Nodes launched in bringup

The drive stack:

1. joy
2. joy_teleop
3. ackermann_to_vesc_node
4. vesc_to_odom_node
5. vesc_driver_node
6. urg_node
7. ackermann_mux
8. static_baselink_to_laser

The diagnostics dashboard:

9. system_diagnostics
10. rosbridge_websocket, with rosapi and rosapi_params
11. a web server for the dashboard page (`python3 -m http.server`, not a ROS node)
12. the camera stream: a GStreamer pipeline and `camera_http` (not ROS nodes)

The dashboard parts can be turned off with launch arguments, all `true` by default:

| Launch argument | Turns off |
|---|---|
| `use_diagnostics` | `system_diagnostics`, rosbridge and the web server |
| `use_camera` | the camera stream |
| `use_lidar` | `urg_node` |

For example `ros2 launch f1tenth_stack bringup_launch.py use_camera:=false`. With `use_diagnostics:=false use_camera:=false`, bringup starts the same 8 nodes it always did; `use_lidar:=false` also leaves out `urg_node`.

## Diagnostics dashboard

A web page, served by the robot, that shows whether the car is OK to drive: battery, VESC, lidar, odometry, camera, controller, temperatures, CPU, memory, Wi-Fi, and which nodes and topics are running, each in green, yellow or red. It also streams the camera, draws the lidar, and can drive the car. Once bringup is running, open `http://<robot ip>:8000/dashboard.html` from a laptop or phone on the robot's Wi-Fi.

See [f1tenth_stack/dashboard/README.md](f1tenth_stack/dashboard/README.md) for setup, the ranges, and how each check works.

## Parameters and topics for dependencies

### vesc_driver

1. Parameters:
   - duty_cycle_min, duty_cycle_max
   - current_min, current_max
   - brake_min, brake_max
   - speed_min, speed_max
   - position_min, position_max
   - servo_min, servo_max
2. Publishes to:
   - sensors/core
   - sensors/servo_position_command
   - sensors/imu
   - sensors/imu/raw
3. Subscribes to:
   - commands/motor/duty_cycle
   - commands/motor/current
   - commands/motor/brake
   - commands/motor/speed
   - commands/motor/position
   - commands/servo/position

### ackermann_to_vesc

1. Parameters:
   - speed_to_erpm_gain
   - speed_to_erpm_offset
   - steering_angle_to_servo_gain
   - steering_angle_to_servo_offset
2. Publishes to:
   - ackermann_cmd
3. Subscribes to:
   - commands/motor/speed
   - commands/servo/position

### vesc_to_odom

1. Parameters:
   - odom_frame
   - base_frame
   - use_servo_cmd_to_calc_angular_velocity
   - speed_to_erpm_gain
   - speed_to_erpm_offset
   - steering_angle_to_servo_gain
   - steering_angle_to_servo_offset
   - wheelbase
   - publish_tf
2. Publishes to:
   - odom
3. Subscribes to:
   - sensors/core
   - sensors/servo_position_command

### system_diagnostics

Part of `f1tenth_stack`; runs the diagnostics dashboard's robot side. See [f1tenth_stack/dashboard/README.md](f1tenth_stack/dashboard/README.md).

1. Parameters:
   - none; its thresholds are constants at the top of `system_diagnostics.py`
2. Publishes to:
   - diagnostics (temperatures, CPU, memory, disk, GPU, network, controller, camera USB link, clock)
   - drive (zero-speed commands from the drive watchdog, marked `header.frame_id = "drive_watchdog"`)
   - commands/motor/speed (speed 0 at 50 Hz while the emergency stop is on)
3. Subscribes to:
   - drive
   - joy
4. Services:
   - ~/emergency_stop, ~/emergency_release
   - ~/controller_disconnect
   - ~/joystick_check

### throttle_interpolator

1. Parameters:
   - rpm_input_topic
   - rpm_output_topic
   - servo_input_topic
   - servo_output_topic
   - max_acceleration
   - speed_max
   - speed_min
   - throttle_smoother_rate
   - speed_to_erpm_gain
   - max_servo_speed
   - steering_angle_to_servo_gain
   - servo_smoother_rate
   - servo_max
   - servo_min
   - steering_angle_to_servo_offset
2. Publishes to:
   - topic described in rpm_output_topic
   - topic described in servo_output_topic
3. Subscribes to:
   - topic described in rpm_input_topic
   - topic described in servo_input_topic

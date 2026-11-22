# USB installation and testing

## Install version 0.2.9

1. Download and extract [MGU-widget-app-0.2.9-Test-Stick.zip](https://github.com/dorindumitras/mgu-widget-app/releases/download/v0.2.9/MGU-widget-app-0.2.9-Test-Stick.zip).
2. Copy `mgu-repo` to the root of the USB drive. If the drive already has that folder, copy or replace the `mgu-home-test` subfolder.
3. Connect the drive, open MGU Store and choose **Check now**. Install or update **MGU widget app Service** to 0.2.9 and then **MGU widget app** to 0.2.9. The service is listed as a dependency.
4. Open MGU widget app and select **Refresh apps**. Allow up to 30 seconds for synchronization. The screen reports the number of prepared apps and the state of the BMW widget connection.

## Check the widgets

1. With the vehicle parked and iDrive on, return to BMW Home and open the original widget picker.
2. Assign an installed app such as Warm-Up to one widget and RideTube to another. Each widget should show the assigned app's name and icon. Apps such as Ambient Drive that already have their own widget remain available through their native widget.
3. Tap each widget, returning to Home between launches. Check a cold launch and a repeat launch, and verify that the other widget keeps its assignment.
4. Check small and large widgets and two placements of the same app. Verify that a newly installed eligible app appears after synchronization and that existing assignments survive a vehicle sleep cycle.
5. If the picker or a launch looks wrong, report the app version, what appeared on the screen and the result of the relevant check. Seats 1.6.3 and Maps on cluster 0.6.12 have known launch issues on the tested unit. Use **All apps** to open those versions.

## Troubleshooting

If the list is empty, open MGU widget app and refresh again. The status screen shows whether the service has sent widget definitions to BMW. Unallocated slots should remain absent from the picker.

From an SSH session on the MGU, the following commands show the service state, recent log lines and the result of the last launch.

```sh
systemctl is-active dorin-mgu-home.service
journalctl -u dorin-mgu-home.service -b -n 60 --no-pager -o cat
node /var/opt/dorin-mgu-home/current/client.js status
```

The app's own log is `dorin_mguhome.log` in its data directory. Report the relevant log lines and the Store message if installation or launch fails.

This test package targets the supported iDrive 7 MainApp profile. It reserves a maximum of 64 assignments for Store apps with one public entry point.

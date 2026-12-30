# Reference lookup

`packages/reference-lookup` resolves a 3-letter navaid id or a 4-letter ICAO location indicator to a latitude and longitude.

The locations come from OurAirports `navaids.csv` and `airports.csv`, which are public domain. Both files ship in `src/reference_lookup/data/` with only the ids and the columns that a lookup reads. Each file is read on its first use. A lookup never opens a connection.

The beacon file has the beacons of the United States, and a Canadian VOR when no US beacon has its id. Only US reports name a beacon as a place, and other countries use the same ids again: `OKC` is also in Japan (D-050).

A miss, or more than one matching row, means the source is unavailable. `tac2iwxxm` then uses the checked-in coordinate table.

To refresh the files, run `make update-reference-locations`, look at the changed lines, and commit them. A beacon that moved changes the coordinates in the IWXXM.

Unit tests read the same files as a deployed app, or a few copied rows. They do not call the host. A pytest plugin fails a test that opens a socket to `ourairports.com` or `davidmegginson.github.io`.

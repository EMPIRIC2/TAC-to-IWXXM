# Reference lookup

`packages/reference-lookup` resolves a 3-letter navaid id or a 4-letter ICAO location indicator to a latitude and longitude.

The locations come from OurAirports `navaids.csv` and `airports.csv`, which are public domain. Both files ship in `src/reference_lookup/data/` with only the ids and the columns that a lookup reads. Each file is read on its first use. A lookup never opens a connection.

A miss, or more than one matching row, means the source is unavailable. `tac2iwxxm` then uses the checked-in coordinate table.

To refresh the files, run `make update-reference-locations`, look at the changed lines, and commit them. A beacon that moved changes the coordinates in the IWXXM.

Unit tests copy a few rows from that dataset. They do not call the host. A pytest plugin fails a test that opens a socket to `ourairports.com` or `davidmegginson.github.io`.

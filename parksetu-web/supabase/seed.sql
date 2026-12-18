-- ParkSetu Nagpur — Sample Places & ~30 Live Reports Seed Script
-- Run in Supabase SQL Editor AFTER schema.sql.
-- Safe to run on an empty database; inserts 12 places across Sitabuldi, Dharampeth & Sadar
-- (including 1 'unverified' place to test filtering) and 30 recent reports so all colours appear.

with inserted_places as (
  insert into places (name, area, main_road, lat, lng, lane_type, parking_allowed, legal_status, source, note)
  values
    -- Sitabuldi (5 places)
    ('Sitabuldi Multi-Level Parking (MLCP)', 'Sitabuldi', 'Sitabuldi Main Road', 21.1466, 79.0868, 'side_lane', true, 'notified', 'NMC / Nagpur Smart City', 'Automated facility; ~240 two-wheelers & 22 cars.'),
    ('Super Market Side Lane', 'Sitabuldi', 'Sitabuldi Main Road', 21.1472, 79.0861, 'side_lane', true, 'notified', 'Nagpur Traffic Police notification', 'Wide side lane feeding Sitabuldi Main Road near Super Market.'),
    ('Variety Square Connector Lane', 'Sitabuldi', 'Central Avenue / Variety Sq', 21.1479, 79.0849, 'side_lane', true, 'no_sign_seen', 'Field survey', 'Quiet connector off Variety Square; check shopfront clearance.'),
    ('Munje Square By-lane', 'Sitabuldi', 'Wardha Road / Munje Sq', 21.1469, 79.0897, 'side_lane', true, 'no_sign_seen', 'Field survey', 'Short side lane near Munje Square; mostly 2W friendly.'),
    ('Jhansi Rani Sq Unverified Alley', 'Sitabuldi', 'Jhansi Rani Square', 21.1491, 79.0820, 'side_lane', true, 'unverified', 'Needs site check', 'Hidden from map until verified on site.'),

    -- Dharampeth (4 places)
    ('Gokulpeth Market Side Lane', 'Dharampeth', 'West High Court Road', 21.1432, 79.0604, 'side_lane', true, 'notified', 'NMC Parking Zone list', 'Marked bay near Gokulpeth Market entrance.'),
    ('Zenda Chowk Inner Lane', 'Dharampeth', 'North Ambazari Road', 21.1419, 79.0628, 'side_lane', true, 'no_sign_seen', 'Field survey', 'Shaded residential-commercial lane; parallel parking possible.'),
    ('Shankar Nagar Sq Feeder Lane', 'Dharampeth', 'Shankar Nagar Main Road', 21.1394, 79.0611, 'side_lane', true, 'no_sign_seen', 'Field survey', 'Good overflow lane 90m off Shankar Nagar Square.'),
    ('Coffee House Square Back Lane', 'Dharampeth', 'WHC Road', 21.1445, 79.0641, 'side_lane', true, 'notified', 'Nagpur Traffic Police', 'Designated 2W/4W side-lane pocket.'),

    -- Sadar (3 places)
    ('Mount Road Side Pocket', 'Sadar', 'Mount Road', 21.1588, 79.0809, 'side_lane', true, 'notified', 'NMC / Traffic Police', 'Legal side-lane pocket behind Mount Road shops.'),
    ('Residency Road Lane (Near Liberty)', 'Sadar', 'Residency Road', 21.1572, 79.0785, 'side_lane', true, 'no_sign_seen', 'Field survey', 'Wide enough for 2W & compact 4W; no no-parking sign seen.'),
    ('Kingsway Hospital Approach Lane', 'Sadar', 'Kingsway Road', 21.1559, 79.0836, 'side_lane', true, 'no_sign_seen', 'Field survey', 'Kept grey in seed data so you can see "No recent reports" state.')
  returning id, name
)
-- Insert 30 reports across 10 active places (leaving Kingsway Approach Lane grey, and Jhansi Rani Alley unverified)
insert into reports (place_id, status, device_id, created_at)
select p.id, v.status, v.device_id, now() - (v.mins_ago || ' minutes')::interval
from inserted_places p
join (
  values
    -- Sitabuldi MLCP -> GREEN (3 both, 1 two_wheeler)
    ('Sitabuldi Multi-Level Parking (MLCP)', 'both', 'seed-dev-01', 4),
    ('Sitabuldi Multi-Level Parking (MLCP)', 'both', 'seed-dev-02', 11),
    ('Sitabuldi Multi-Level Parking (MLCP)', 'both', 'seed-dev-03', 19),
    ('Sitabuldi Multi-Level Parking (MLCP)', 'two_wheeler', 'seed-dev-04', 28),

    -- Super Market Side Lane -> YELLOW (2 two_wheeler, 1 both)
    ('Super Market Side Lane', 'two_wheeler', 'seed-dev-05', 5),
    ('Super Market Side Lane', 'two_wheeler', 'seed-dev-06', 16),
    ('Super Market Side Lane', 'both', 'seed-dev-07', 31),

    -- Variety Square Connector Lane -> RED (3 full, 1 two_wheeler)
    ('Variety Square Connector Lane', 'full', 'seed-dev-08', 3),
    ('Variety Square Connector Lane', 'full', 'seed-dev-09', 14),
    ('Variety Square Connector Lane', 'full', 'seed-dev-10', 24),
    ('Variety Square Connector Lane', 'two_wheeler', 'seed-dev-11', 35),

    -- Munje Square By-lane -> GREEN (2 both)
    ('Munje Square By-lane', 'both', 'seed-dev-12', 8),
    ('Munje Square By-lane', 'both', 'seed-dev-13', 22),

    -- Gokulpeth Market Side Lane -> GREEN (3 both, 1 two_wheeler)
    ('Gokulpeth Market Side Lane', 'both', 'seed-dev-14', 6),
    ('Gokulpeth Market Side Lane', 'both', 'seed-dev-15', 15),
    ('Gokulpeth Market Side Lane', 'both', 'seed-dev-16', 29),
    ('Gokulpeth Market Side Lane', 'two_wheeler', 'seed-dev-17', 38),

    -- Zenda Chowk Inner Lane -> YELLOW (2 two_wheeler)
    ('Zenda Chowk Inner Lane', 'two_wheeler', 'seed-dev-18', 9),
    ('Zenda Chowk Inner Lane', 'two_wheeler', 'seed-dev-19', 26),

    -- Shankar Nagar Sq Feeder Lane -> RED (2 full, 1 both)
    ('Shankar Nagar Sq Feeder Lane', 'full', 'seed-dev-20', 7),
    ('Shankar Nagar Sq Feeder Lane', 'full', 'seed-dev-21', 18),
    ('Shankar Nagar Sq Feeder Lane', 'both', 'seed-dev-22', 33),

    -- Coffee House Square Back Lane -> GREEN (2 both, 1 full)
    ('Coffee House Square Back Lane', 'both', 'seed-dev-23', 10),
    ('Coffee House Square Back Lane', 'both', 'seed-dev-24', 21),
    ('Coffee House Square Back Lane', 'full', 'seed-dev-25', 40),

    -- Mount Road Side Pocket -> GREEN (2 both)
    ('Mount Road Side Pocket', 'both', 'seed-dev-26', 12),
    ('Mount Road Side Pocket', 'both', 'seed-dev-27', 27),

    -- Residency Road Lane (Near Liberty) -> YELLOW (1 both, 1 two_wheeler, 1 full)
    ('Residency Road Lane (Near Liberty)', 'both', 'seed-dev-28', 13),
    ('Residency Road Lane (Near Liberty)', 'two_wheeler', 'seed-dev-29', 23),
    ('Residency Road Lane (Near Liberty)', 'full', 'seed-dev-30', 37)
) as v(place_name, status, device_id, mins_ago)
  on p.name = v.place_name;

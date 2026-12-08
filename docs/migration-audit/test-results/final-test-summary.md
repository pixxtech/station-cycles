# Final test suite: staging

Run 2026-12-08T14:05:51.565Z against https://new.stationbicycles.co.uk and https://staging-api.stationbicycles.co.uk.

| Group | Pass | Fail |
|---|---|---|
| old-url | 1750 | 7 |
| redirect-homepage | 1 | 0 |
| image | 1205 | 16 |
| image-legacy-path | 1 | 0 |
| security-api | 9 | 0 |
| security-site | 4 | 0 |
| api | 1 | 0 |
| site | 2 | 0 |
| isolation | 5 | 1 |
| seo | 3 | 0 |

## Failures

- **old-url** /accessories/carrier-racks/m-wave-racky-baseplate-carrier-plate/prod_1908.html: expected 301 -> /accessories/carriers-and-parts/cat_100.html, got 301 -> /accessories/car-racks/cat_83.html (200)
- **old-url** /accessories/gloves/cat_270.html: expected 301 -> /accessories/cat_123.html, got 301 -> /summer-deals/gloves/cat_217.html (404)
- **old-url** /accessories/gloves/madison-freewheel-mitts/prod_1789.html: expected 301 -> /accessories/cat_123.html, got 301 -> /summer-deals/gloves/cat_217.html (404)
- **old-url** /accessories/gloves/oxford-bright-gloves-3-0-black/prod_1924.html: expected 301 -> /accessories/cat_123.html, got 301 -> /summer-deals/gloves/cat_217.html (404)
- **old-url** /brakes-and-components/brakes-pads/cat_278.html: expected 301 -> /parts/disc-brake-pads/cat_222.html, got 301 -> /parts/breaks-and-parts/cat_11.html (200)
- **old-url** /cycle-security-pledge/info_114.html: expected 404, got 301
- **old-url** /gift-voucher/cat_290.html: expected 404, got 301
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/all%20/British%20Eagle%20Verona%2026%E2%80%9D%20Ladies%20Mountain%20Bike.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/all%20/Mongoose%20Rockadile%2026%E2%80%9D%20Mountain%20Ladies%20Bike%201.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/all%20/Peugeot%20Red%20Formula%2026%E2%80%9D%20Mountain%20Ladies%20Bike.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/00000/Used%20Specialized%2026%E2%80%9D%20Mountain%20Bike.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0002.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0003.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0008.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0006.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0023.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0032.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0035.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/bikes/HPIM0047.JPG: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/ELECTRIC%20BIKES/Commute%20Ex%20Gents%202020%2019%E2%80%9D%20inches.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/ELECTRIC%20BIKES/Commute%20Ex%20Ladies%202020%2015%E2%80%9D%20Electric%20Bike.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/ELECTRIC%20BIKES/Commute%20Ex%20Ladies%202020%2017%E2%80%9D%20Electric%20Bike.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **image** https://staging-api.stationbicycles.co.uk/images/uploads/ELECTRIC%20BIKES/Commute%20Ex%20Gents%202020%2021%E2%80%9D%20inches.jpg: expected 200 image/*, got 404 text/plain; charset=utf-8
- **isolation** API X-Robots-Tag: expected noindex, got 


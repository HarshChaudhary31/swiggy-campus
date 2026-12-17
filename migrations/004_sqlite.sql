CREATE TABLE service_hours (
	id INTEGER NOT NULL, 
	created INTEGER, 
	restaurant INTEGER, 
	late INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (restaurant), 
	FOREIGN KEY(restaurant) REFERENCES restaurants (id)
);
CREATE INDEX ix_service_hours_restaurant ON service_hours (restaurant);
CREATE INDEX ix_service_hours_created ON service_hours (created);
CREATE TABLE pool_limits (
	id INTEGER NOT NULL, 
	created INTEGER, 
	pool INTEGER, 
	places INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (pool), 
	FOREIGN KEY(pool) REFERENCES pools (id)
);
CREATE INDEX ix_pool_limits_pool ON pool_limits (pool);
CREATE INDEX ix_pool_limits_created ON pool_limits (created);

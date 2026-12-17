CREATE TABLE password_resets (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	digest VARCHAR, 
	expires INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (student), 
	FOREIGN KEY(student) REFERENCES users (id)
);
CREATE INDEX ix_password_resets_created ON password_resets (created);
CREATE INDEX ix_password_resets_student ON password_resets (student);
CREATE TABLE campus_info (
	id INTEGER NOT NULL, 
	created INTEGER, 
	campus INTEGER, 
	city VARCHAR, 
	state VARCHAR, 
	active INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (campus), 
	FOREIGN KEY(campus) REFERENCES colleges (id)
);
CREATE INDEX ix_campus_info_campus ON campus_info (campus);
CREATE INDEX ix_campus_info_created ON campus_info (created);
CREATE TABLE campus_requests (
	id INTEGER NOT NULL, 
	created INTEGER, 
	name VARCHAR, 
	city VARCHAR, 
	state VARCHAR, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_campus_requests_created ON campus_requests (created);
CREATE TABLE coverage (
	id INTEGER NOT NULL, 
	created INTEGER, 
	campus INTEGER, 
	restaurant INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (campus, restaurant), 
	FOREIGN KEY(campus) REFERENCES colleges (id), 
	FOREIGN KEY(restaurant) REFERENCES restaurants (id)
);
CREATE INDEX ix_coverage_restaurant ON coverage (restaurant);
CREATE INDEX ix_coverage_created ON coverage (created);
CREATE INDEX ix_coverage_campus ON coverage (campus);
CREATE TABLE food_info (
	id INTEGER NOT NULL, 
	created INTEGER, 
	item INTEGER, 
	category VARCHAR, 
	ingredients VARCHAR, 
	description VARCHAR, 
	image INTEGER, 
	prep INTEGER, 
	tags VARCHAR, 
	PRIMARY KEY (id), 
	UNIQUE (item), 
	FOREIGN KEY(item) REFERENCES menu_items (id)
);
CREATE INDEX ix_food_info_created ON food_info (created);
CREATE INDEX ix_food_info_item ON food_info (item);

CREATE TABLE colleges (
	id INTEGER NOT NULL, 
	created INTEGER, 
	name VARCHAR, 
	domain VARCHAR, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_colleges_created ON colleges (created);
CREATE TABLE surveys (
	id INTEGER NOT NULL, 
	created INTEGER, 
	answers JSON, 
	seed INTEGER, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_surveys_created ON surveys (created);
CREATE TABLE settings (
	id INTEGER NOT NULL, 
	created INTEGER, 
	delivery INTEGER, 
	platform INTEGER, 
	tax INTEGER, 
	minimum INTEGER, 
	completion INTEGER, 
	sharing INTEGER, 
	referral INTEGER, 
	credit INTEGER, 
	PRIMARY KEY (id)
);
CREATE INDEX ix_settings_created ON settings (created);
CREATE TABLE users (
	id INTEGER NOT NULL, 
	created INTEGER, 
	name VARCHAR, 
	email VARCHAR, 
	password VARCHAR, 
	role VARCHAR, 
	campus INTEGER, 
	verified INTEGER, 
	pin VARCHAR, 
	token VARCHAR, 
	expires INTEGER, 
	ref INTEGER, 
	veg INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (email), 
	FOREIGN KEY(campus) REFERENCES colleges (id)
);
CREATE INDEX ix_users_campus ON users (campus);
CREATE INDEX ix_users_created ON users (created);
CREATE TABLE pickup_points (
	id INTEGER NOT NULL, 
	created INTEGER, 
	campus INTEGER, 
	name VARCHAR, 
	note VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(campus) REFERENCES colleges (id)
);
CREATE INDEX ix_pickup_points_created ON pickup_points (created);
CREATE INDEX ix_pickup_points_campus ON pickup_points (campus);
CREATE TABLE feedback (
	id INTEGER NOT NULL, 
	created INTEGER, 
	survey INTEGER, 
	note VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(survey) REFERENCES surveys (id)
);
CREATE INDEX ix_feedback_survey ON feedback (survey);
CREATE INDEX ix_feedback_created ON feedback (created);
CREATE TABLE budgets (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	monthly INTEGER, 
	daily INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (student), 
	FOREIGN KEY(student) REFERENCES users (id)
);
CREATE INDEX ix_budgets_student ON budgets (student);
CREATE INDEX ix_budgets_created ON budgets (created);
CREATE TABLE restaurants (
	id INTEGER NOT NULL, 
	created INTEGER, 
	name VARCHAR, 
	owner INTEGER, 
	rating INTEGER, 
	cuisine VARCHAR, 
	eta INTEGER, 
	capacity INTEGER, 
	available INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(owner) REFERENCES users (id)
);
CREATE INDEX ix_restaurants_created ON restaurants (created);
CREATE INDEX ix_restaurants_owner ON restaurants (owner);
CREATE TABLE rewards (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	reason VARCHAR, 
	points INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (student, reason), 
	FOREIGN KEY(student) REFERENCES users (id)
);
CREATE INDEX ix_rewards_created ON rewards (created);
CREATE INDEX ix_rewards_student ON rewards (student);
CREATE TABLE referrals (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	friend INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (friend), 
	FOREIGN KEY(student) REFERENCES users (id), 
	FOREIGN KEY(friend) REFERENCES users (id)
);
CREATE INDEX ix_referrals_friend ON referrals (friend);
CREATE INDEX ix_referrals_created ON referrals (created);
CREATE INDEX ix_referrals_student ON referrals (student);
CREATE TABLE menu_items (
	id INTEGER NOT NULL, 
	created INTEGER, 
	restaurant INTEGER, 
	name VARCHAR, 
	price INTEGER, 
	veg INTEGER, 
	available INTEGER, 
	offer INTEGER, 
	until INTEGER, 
	protein INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(restaurant) REFERENCES restaurants (id)
);
CREATE INDEX ix_menu_items_restaurant ON menu_items (restaurant);
CREATE INDEX ix_menu_items_created ON menu_items (created);
CREATE TABLE pools (
	id INTEGER NOT NULL, 
	created INTEGER, 
	restaurant INTEGER, 
	point INTEGER, 
	host INTEGER, 
	kind VARCHAR, 
	deadline INTEGER, 
	scheduled INTEGER, 
	code VARCHAR, 
	status VARCHAR, 
	seed INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (code), 
	FOREIGN KEY(restaurant) REFERENCES restaurants (id), 
	FOREIGN KEY(point) REFERENCES pickup_points (id), 
	FOREIGN KEY(host) REFERENCES users (id)
);
CREATE INDEX ix_pools_restaurant ON pools (restaurant);
CREATE INDEX ix_pools_created ON pools (created);
CREATE INDEX ix_pools_point ON pools (point);
CREATE INDEX ix_pools_host ON pools (host);
CREATE TABLE subscriptions (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	restaurant INTEGER, 
	credits INTEGER, 
	count INTEGER, 
	expires INTEGER, 
	cost INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(student) REFERENCES users (id), 
	FOREIGN KEY(restaurant) REFERENCES restaurants (id)
);
CREATE INDEX ix_subscriptions_restaurant ON subscriptions (restaurant);
CREATE INDEX ix_subscriptions_created ON subscriptions (created);
CREATE INDEX ix_subscriptions_student ON subscriptions (student);
CREATE TABLE bookings (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	restaurant INTEGER, 
	size INTEGER, 
	occasion VARCHAR, 
	total INTEGER, 
	slot INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(student) REFERENCES users (id), 
	FOREIGN KEY(restaurant) REFERENCES restaurants (id)
);
CREATE INDEX ix_bookings_created ON bookings (created);
CREATE INDEX ix_bookings_student ON bookings (student);
CREATE INDEX ix_bookings_restaurant ON bookings (restaurant);
CREATE TABLE participants (
	id INTEGER NOT NULL, 
	created INTEGER, 
	pool INTEGER, 
	student INTEGER, 
	ready INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (pool, student), 
	FOREIGN KEY(pool) REFERENCES pools (id), 
	FOREIGN KEY(student) REFERENCES users (id)
);
CREATE INDEX ix_participants_student ON participants (student);
CREATE INDEX ix_participants_created ON participants (created);
CREATE INDEX ix_participants_pool ON participants (pool);
CREATE TABLE orders (
	id INTEGER NOT NULL, 
	created INTEGER, 
	pool INTEGER, 
	status VARCHAR, 
	start INTEGER, 
	seed INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (pool), 
	FOREIGN KEY(pool) REFERENCES pools (id)
);
CREATE INDEX ix_orders_pool ON orders (pool);
CREATE INDEX ix_orders_created ON orders (created);
CREATE TABLE redemptions (
	id INTEGER NOT NULL, 
	created INTEGER, 
	subscription INTEGER, 
	slot INTEGER, 
	pool INTEGER, 
	value INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (subscription, slot), 
	FOREIGN KEY(subscription) REFERENCES subscriptions (id), 
	FOREIGN KEY(pool) REFERENCES pools (id)
);
CREATE INDEX ix_redemptions_pool ON redemptions (pool);
CREATE INDEX ix_redemptions_created ON redemptions (created);
CREATE INDEX ix_redemptions_subscription ON redemptions (subscription);
CREATE TABLE carts (
	id INTEGER NOT NULL, 
	created INTEGER, 
	member INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (member), 
	FOREIGN KEY(member) REFERENCES participants (id)
);
CREATE INDEX ix_carts_created ON carts (created);
CREATE INDEX ix_carts_member ON carts (member);
CREATE TABLE payments (
	id INTEGER NOT NULL, 
	created INTEGER, 
	member INTEGER, 
	"order" INTEGER, 
	amount INTEGER, 
	saved INTEGER, 
	pin VARCHAR, 
	collected INTEGER, 
	fee INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (member), 
	FOREIGN KEY(member) REFERENCES participants (id), 
	FOREIGN KEY("order") REFERENCES orders (id)
);
CREATE INDEX ix_payments_created ON payments (created);
CREATE INDEX ix_payments_order ON payments ("order");
CREATE INDEX ix_payments_member ON payments (member);
CREATE TABLE order_items (
	id INTEGER NOT NULL, 
	created INTEGER, 
	member INTEGER, 
	item INTEGER, 
	qty INTEGER, 
	price INTEGER, 
	name VARCHAR, 
	PRIMARY KEY (id), 
	FOREIGN KEY(member) REFERENCES participants (id), 
	FOREIGN KEY(item) REFERENCES menu_items (id)
);
CREATE INDEX ix_order_items_member ON order_items (member);
CREATE INDEX ix_order_items_created ON order_items (created);
CREATE INDEX ix_order_items_item ON order_items (item);
CREATE TABLE cart_items (
	id INTEGER NOT NULL, 
	created INTEGER, 
	cart INTEGER, 
	item INTEGER, 
	qty INTEGER, 
	price INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (cart, item), 
	FOREIGN KEY(cart) REFERENCES carts (id), 
	FOREIGN KEY(item) REFERENCES menu_items (id)
);
CREATE INDEX ix_cart_items_created ON cart_items (created);
CREATE INDEX ix_cart_items_item ON cart_items (item);
CREATE INDEX ix_cart_items_cart ON cart_items (cart);

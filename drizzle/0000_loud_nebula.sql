CREATE TABLE `batches` (
	`revision` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `batches_id_unique` ON `batches` (`id`);--> statement-breakpoint
CREATE TABLE `movements` (
	`batch` text NOT NULL,
	`line` integer NOT NULL,
	`zone` text NOT NULL,
	`sku` text NOT NULL,
	`delta` integer NOT NULL,
	PRIMARY KEY(`batch`, `line`),
	FOREIGN KEY (`batch`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`zone`,`sku`) REFERENCES `stock`(`zone`,`sku`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "delta_bounds" CHECK(typeof("movements"."delta") = 'integer' AND abs("movements"."delta") BETWEEN 1 AND 10000)
);
--> statement-breakpoint
CREATE INDEX `movements_by_stock` ON `movements` (`zone`,`sku`);--> statement-breakpoint
CREATE TABLE `products` (
	`sku` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`threshold` integer NOT NULL,
	CONSTRAINT "valid_min" CHECK("products"."threshold" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_name_unique` ON `products` (`name`);--> statement-breakpoint
CREATE TABLE `stock` (
	`zone` text NOT NULL,
	`sku` text NOT NULL,
	`units` integer NOT NULL,
	PRIMARY KEY(`zone`, `sku`),
	FOREIGN KEY (`zone`) REFERENCES `zones`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sku`) REFERENCES `products`(`sku`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_bounds" CHECK(typeof("stock"."units") = 'integer' AND "stock"."units" BETWEEN 0 AND 999999)
);
--> statement-breakpoint
CREATE TABLE `zones` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `zones_name_unique` ON `zones` (`name`);
package ru.ildar.schoolpoint;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
@ConfigurationPropertiesScan
public class SchoolPointApplication {

    public static void main(String[] args) {
        System.err.println("[MAIN] Before SpringApplication.run()");
        ConfigurableApplicationContext context =
                SpringApplication.run(SchoolPointApplication.class, args);
        System.err.println("[MAIN] After SpringApplication.run()");
    }

}

package ru.ildar.schoolpoint;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class SchoolPointApplication {

    public static void main(String[] args) {
        SpringApplication.run(SchoolPointApplication.class, args);
    }

}
